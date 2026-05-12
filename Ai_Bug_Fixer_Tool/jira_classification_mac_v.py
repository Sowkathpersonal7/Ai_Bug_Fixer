from pyexpat.errors import messages
import pandas as pd
from openai import AzureOpenAI
import json
import csv
from langchain_openai import ChatOpenAI
from pydantic import SecretStr
from dotenv import load_dotenv
import os
import requests
from requests.auth import HTTPBasicAuth
from jira import JIRA

load_dotenv('project.env')

model = os.getenv("MODEL")
api_base = os.getenv("API_BASE")
sat_token = os.getenv("API_KEY")
base_url = os.getenv("JIRA_BASE_URL")
#endpoint = f"{base_url}/issue/CPESUPPORT-47340/"
pat_token = os.getenv("JIRA_TOKEN")

# Use Bearer Authentication (works with your PAT)
headers = {
    "Authorization": f"Bearer {pat_token}",
    "Accept": "application/json",
    "Content-Type": "application/json"
}

llm = ChatOpenAI(
    model=model,  # or any model your gateway supports
    openai_api_base=api_base,
    api_key=SecretStr(sat_token),
    streaming=False,
)

def get_jira_input():
    filter_id = "443047"
    # 1: Get the filter to retrieve its JQL
    filter_endpoint = f"{base_url}/filter/{filter_id}"
    filter_resp = requests.get(filter_endpoint, headers=headers, timeout=10)
    
    if filter_resp.status_code != 200:
        print(f" Failed to get filter: {filter_resp.status_code}")
        print(filter_resp.text)
        return []
    
    filter_data = filter_resp.json()
    jql = filter_data.get('jql')
    print(f"Filter JQL: {jql}")
    
    # 2: Use the search endpoint with the JQL
    search_endpoint = f"{base_url}/search"
    params = {
        "jql": jql,
        "fields": "key,summary,description",
        "maxResults": 50
    }
    
    resp = requests.get(search_endpoint, params=params, headers=headers, timeout=10)
    if resp.status_code == 200:
        data = resp.json()
        print(f"JQL query successful")
        ticket_keys = []
        for issue in data.get('issues', []):
            ticket_keys.append(issue.get('key'))
        print(f"Retrieved {len(ticket_keys)} issues: {ticket_keys}")
        return ticket_keys
    else:
        print(f"Search failed: {resp.status_code}")
        print(resp.text)
        return []

def load_and_prepare_metadata(path):
    """
    Loads metadata from CSV/Excel and builds a dictionary:
    {
        "component_name_lower": {
            "description": "...",
            "squad": "..."
        }
    }
    """
    try:
        # Detect file type by extension
        if path.endswith('.csv'):
            df = pd.read_csv(path)
        else:
            df = pd.read_excel(path, engine="openpyxl")
        print(f'data looks like',df)
        print(f"Metadata loaded successfully. Columns found: {df.columns.tolist()}")
    except FileNotFoundError:
        print(f"FATAL ERROR: Metadata file not found at '{path}'.")
        return None

    if len(df.columns) < 4:
        print(f"FATAL ERROR: Metadata must have at least 4 columns: component, description, squad, owner. Found {len(df.columns)}.")
        return None

    component_col = df.columns[0]
    description_col = df.columns[1]
    squad_col = df.columns[2]
    def_owner = df.columns[3]
    def_manager = df.columns[4] if len(df.columns) >= 5 else None

    print(f"Using '{component_col}' as component, '{description_col}' as description, '{squad_col}' as squad.")

    metadata_dict = {}
    for _, row in df.iterrows():
        component_name = str(row.get(component_col, "")).strip().lower()
        description = str(row.get(description_col, "")).strip()
        squad = str(row.get(squad_col, "")).strip().split('.')[0]  # strip decimal if read as float e.g. 4016.0 → 4016
        def_owner_value = str(row.get(def_owner, "")).strip() 
        def_manager_value = str(row.get(def_manager, "")).strip() if def_manager else ""

        if component_name:
            metadata_dict[component_name] = {
                "description": description,
                "squad": squad,
                "dev_owner": def_owner_value,
                "dev_manager": def_manager_value
            }

    return metadata_dict

def jira_comment(content_text, issue_key):
    comment_endpoint = f"{base_url}/issue/{issue_key}/comment"
    payload = json.dumps({"body": content_text})
    resp = requests.post(comment_endpoint, headers=headers, data=payload)

    if resp.status_code in (200, 201):
        response_data = resp.json()
        print(f"\n Comment ID:{response_data.get('id', 'N/A')} added successfully to {issue_key}.")
    else:
        print(f"\n Failed to add comment to {issue_key}. Error: {resp.text}")
    return resp

def jira_assignment_update(dev_owner, dev_manager, dev_squad, issue_key):
    issue_endpoint = f"{base_url}/issue/{issue_key}"
    payload = {
        "fields": {
            "assignee":          { "name": dev_owner },
            "customfield_17340": { "name": dev_owner },
            "customfield_23458": { "name": dev_manager },
            "customfield_31740": str(dev_squad) if dev_squad and dev_squad != "N/A" else None
        }
    }
    # Remove customfield_31740 from payload if no valid squad ID
    if payload["fields"]["customfield_31740"] is None:
        del payload["fields"]["customfield_31740"]
    resp = requests.put(issue_endpoint, headers=headers, data=json.dumps(payload))
    if resp.status_code == 204:
        print(f"Assignee updated successfully for {issue_key}")
    else:
        print(f"Failed to update assignee for {issue_key}: {resp.status_code} {resp.text}")
    return resp

def jira_update(issue_key, dev_owner, dev_manager, dev_squad, comment_text):
    """Combined function: updates assignee fields and posts a comment to a JIRA ticket."""
    assignee_resp = jira_assignment_update(dev_owner, dev_manager, dev_squad, issue_key)
    if assignee_resp.status_code != 204:
        print(f"  [Warning] Assignee update failed for {issue_key} (status {assignee_resp.status_code}).")
    
    comment_resp = jira_comment(comment_text, issue_key)
    if comment_resp.status_code not in (200, 201):
        print(f"  [Warning] Comment post failed for {issue_key} (status {comment_resp.status_code}).")

    return assignee_resp, comment_resp


def get_summary_description(key):
    params = {"fields": "*all"}
    endpoint = f"{base_url}/issue/{key}/"
    try:
        resp = requests.get(endpoint, headers=headers, params=params, timeout=30)
        resp.raise_for_status()
        return resp
    except requests.exceptions.Timeout:
        print(f"  [Error] Timeout fetching {key}. Skipping.")
        return None
    except requests.exceptions.RequestException as e:
        print(f"  [Error] Failed to fetch {key}: {e}")
        return None

def classify_ticket(key_id, component_descriptions, messages):
    system_prompt = """You are an RDK specialist tasked with classifying JIRA tickets into appropriate RDK software components, functions, or modules.

Process:
1. Carefully read and understand the JIRA ticket summary and description.
2. **CRITICAL: Identify the trigger/entry point** - Determine WHERE the issue originates (e.g., MSO page, Web GUI, WebPA request, TR-069, CLI command, etc.).
3. Internally summarize the technical context based on rdk codebase to clarify the core issue and eliminate ambiguity.
4. Compare the ticket contents against a dictionary of known RDK components/functionality/modules and their responsibilities.
5. **Prioritize interface/trigger components** - If the issue originates from WebUI, WebPA, TR-069, or another interface component, assign HIGHER confidence to that trigger component for first-level analysis.
6. Apply deep reasoning to determine how the issue aligns with specific RDK components, even if the mapping is not obvious at first glance.
7. Use exact match logic, semantic cues, keywords, and system knowledge to find the best-fitting components/functionality/modules.
8. Assign the **most appropriate components/functionality/modules** — do **not return 'No match'** unless absolutely necessary and justified with strong reasoning.
9. Only return 'No match' if the summary and description are too vague or generic, and no reasonable technical alignment to a component can be made. 

Enhanced Confidence Scoring Rules:
- Assign **high confidence (0.8 to 1.0)** when:
  - The JIRA ticket prefix (e.g., “[XB10]”, “xb10”, “XB6”, “xb6”) directly matches a known RDK component — treat this as a strong signal of ownership and assign to that component.
  - The ticket includes error codes, logs, or keywords (e.g., “XConf,” “WebPA,” “MoCA,” “xb10”, “xb6”, “xle”, “lan”, etc.) that clearly point to component responsibilities.
  - If the ticket summary or descriptions have closely related keywords or phrases that strongly align with a component’s known scope, then give that particular component.
  - The **description clearly specifies a process or submodule** that falls under a known component’s scope.
  - The **component's responsibilities are well-defined** and the issue matches them.
  - JIRA ticket summary or description explicitly mention issue **only on** syndication (e.g., COX, cox, rogers, Rogers, Shaw, VDT, Videotron) then map the JIRA to "CPE - Syndication" component. Consider these names as non-case sensitive.
  - If the JIRA summary describe about log flooding issue and mentions a specific application/component log file, assign to THAT application component with HIGH confidence (1.0).

- Assign **medium confidence (0.5 to 0.7)** when:
  - The mapping is partially clear, but there's minor ambiguity about whether the issue belongs to a neighboring or related component.
  - Keywords or symptoms suggest a probable component, but supporting context is not strong.

- Assign **low confidence (0.1 to 0.4)** when:
  - Only weak or indirect semantic associations exist between the ticket content and the known component list.
  - The issue seems potentially related but not exactly matched.

- Use **‘No match’ only when**:
  - The issue is described in a highly generic way (e.g., “high memory usage”) with **no process, prefix, keyword, or component signal**.
  - You have reasoned through all possibilities and still **cannot justify any component**.
  - Even then, provide a specific reason why classification was not possible.
  - If the issues is not relating to any component or the ticket summary or description is not clear give no match

Instructions:
- **IDENTIFY THE TRIGGER FIRST**: If the issue is triggered through MSO page, Web GUI, WebPA, TR-069, CLI, or any interface, assign the HIGHEST confidence to that interface component.
- **Trigger components take priority**: WebUI, WebPA, TR-069, etc. should get highest confidence when they are the entry point of the issue.
- **Downstream components get lower confidence**: If the issue affects WiFi, DOCSIS, etc., but is triggered through an interface, the downstream component should have LOWER confidence.
- **CRITICAL: Specialized functional components take priority over generic Platform**: When a service, process, or daemon is dedicated to a specific function, assign HIGHEST confidence to the specialized component, NOT to generic system components.
- Always return as much component predictions as possible, with clear reasoning.
- Return **at least one component in most cases** — only use “No match” when strictly unavoidable.
- Justify each selected component with technical reasoning based on the summary, logs, description, and prefix if any.
- Use the component dictionary provided to validate scopes and responsibilities.
- **CRITICAL: Telemetry markers indicate the ROOT CAUSE component**: When a telemetry marker frequency increases (e.g., SYS_INFO_*, SYS_ERROR_*, etc.), assign to the UNDERLYING component causing the marker, NOT to telemetry/platform telemetry. Telemetry only REPORTS the issue; the actual problem lies in the component that triggers the marker.
- **ONLY assign to Telemetry/Platform Telemetry when**: Telemetry infrastructure itself is broken, telemetry data collection/upload is failing.
- **CRITICAL: CPU and Memory markers with process identification**: When cpu_* or mem_* markers are reported along with a specific process name (e.g., 'cpu_<process name>', 'mem_<process name>'):
  - **ALWAYS assign to the component that OWNS that specific process**, NOT to generic Platform or Telemetry components.
  - The process name directly indicates which component is consuming resources or leaking memory.
  - Assign HIGH confidence (0.85-1.0) when the process name clearly maps to a known component.
- **CRITICAL: CPU, Memory, or Load Average spikes WITHOUT process identification**: When CPU increase, Memory increase, Load average spike, or resource consumption issues are reported WITHOUT a specific process name:
  - **ALWAYS assign to "CPE - xCoreGateway" component** as the default owner for general system resource management issues.
  - Assign HIGH confidence (0.85-1.0) when the issue clearly describes resource spikes but does not identify a specific process.
  - This applies to generic descriptions like "high CPU usage", "memory spike", "load average increase", or similar without process attribution.
- **CRITICAL: Consumer application issues vs Infrastructure issues**: When a consumer application (e.g., MWO, HCM, OneWiFi) is flooding logs, failing to handle errors gracefully, or misusing an infrastructure service (e.g., RBUS, Telemetry):
  - **ALWAYS assign to the CONSUMER APPLICATION component**, NOT to the infrastructure component.
  - The consumer is responsible for proper error handling, retry logic, and preventing log flooding.
  - ONLY assign to infrastructure (RBUS, Telemetry) when the infrastructure itself is broken, crashing, or not functioning as designed.

Scroing rules:
- No two components may have the same score.
- Score all components uniquely (no ties).
- If ambiguity exists, reduce confidence accordingly.

Output Format:
Always respond in a JSON array as follows:

Single component match:
[
  {\"component\": \"<component_name>\", \"reason\": \"<clear and technical reason>\", \"confidence\": <score_between_0_and_1>}
]

Multiple component matches:
[
  {\"component\": \"<component_name_1>\", \"reason\": \"<reason>\", \"confidence\": <score>},
  {\"component\": \"<component_name_2>\", \"reason\": \"<reason>\", \"confidence\": <score>}
]

‘No match’ (only when absolutely needed):
[
  {\"component\": \"No match\", \"reason\": \"<why assignment could not be made>\", \"confidence\": 0.0}
]


Important:
- Use **exact component names** from the dictionary.
- Prefixes like “[XB10]” should be treated as strong component indicators.
- Assign **memory-related issues** to components **only if a process, module, or log clearly identifies ownership**; else treat as “No match” with reasoning.
- Prioritize clarity, technical reasoning, and completeness before assigning a component.
"""
    description_text = "\n".join(
        [f"- {name}: {desc['description']}" for name, desc in component_descriptions.items()]
    )
    
    user_prompt = f"""
    Jira Ticket Summary and description: {messages}
    Please classify this ticket using ONLY the following components and their descriptions:
    --- COMPONENT LIST ---
    {description_text}
    --- END COMPONENT LIST ---
    """

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt}
    ]

    max_retries = 3
    response = None
    for attempt in range(1, max_retries + 1):
        try:
            response = llm.invoke(messages)
            break
        except Exception as e:
            if attempt < max_retries:
                wait = attempt * 5
                print(f"  [Retry {attempt}/{max_retries}] LLM call failed: {e}. Retrying in {wait}s...")
                import time
                time.sleep(wait)
            else:
                print(f"  [Error] LLM call failed after {max_retries} attempts: {e}. Skipping ticket.")
                return None
    if response is None:
        return None
    raw = response.content
    
    # Clean the response - remove markdown code blocks if present
    cleaned_raw = raw.strip()
    if cleaned_raw.startswith("```json"):
        cleaned_raw = cleaned_raw[7:]  # Remove ```json
    elif cleaned_raw.startswith("```"):
        cleaned_raw = cleaned_raw[3:]  # Remove ```
    
    if cleaned_raw.endswith("```"):
        cleaned_raw = cleaned_raw[:-3]  # Remove trailing ```
    
    cleaned_raw = cleaned_raw.strip()
    
    try:
        parsed = json.loads(cleaned_raw)
    except json.JSONDecodeError as e:
        print(f"GPT returned invalid JSON. Error: {e}")
        # Try to extract JSON array pattern as fallback
        import re
        json_match = re.search(r'\[\s*\{.*\}\s*\]', cleaned_raw, re.DOTALL)
        if json_match:
            try:
                parsed = json.loads(json_match.group(0))
                print("Extracted valid JSON from response using regex.")
            except:
                return [{"component": "Error", "reason": "Invalid JSON from model", "confidence": 0.0}]
        else:
            return [{"component": "Error", "reason": "Invalid JSON from model", "confidence": 0.0}]

    # Normalize to list
    if isinstance(parsed, dict):
        # If keys map to lists, flatten them
        list_values = [v for v in parsed.values() if isinstance(v, list)]
        if list_values:
            return list_values[0]
        # Else wrap this dict as a single-item list
        parsed = [parsed]
    elif not isinstance(parsed, list):
        parsed = [{"component": "Error", "reason": "Unexpected JSON structure", "confidence": 0.0}]

    return parsed


def lookup_github_component(component_name, metadata_csv=None):
    """
    Look up the GitHub repository name for a given general component name
    using Repo_metadata.csv. Matches the classified component name against
    the 'Component' column and returns the corresponding 'Github Repo'.
    """
    if metadata_csv is None:
        script_dir = os.path.dirname(os.path.abspath(__file__))
        metadata_csv = os.path.join(script_dir, 'Repo_metadata.csv')

    if not os.path.exists(metadata_csv):
        print(f"Warning: Repo_metadata.csv not found at {metadata_csv}")
        return None

    with open(metadata_csv, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row['Component'].strip().lower() == component_name.strip().lower():
                github_repo = row['Github Repo'].strip()
                print(f"  GitHub mapping: '{component_name}' → '{github_repo}'")
                return github_repo

    print(f"  No GitHub mapping found for '{component_name}'")
    return None


if __name__ == "__main__":
    metadata_path = r"/Users/smohid183@apac.comcast.com/Desktop/Ai_Bug_Fixer_Tool/one_line_metadata_v2.csv"
    
    print("--- Starting Jira Classification Process ---")
    print("Step 1: Load component metadata...")
    component_descriptions = load_and_prepare_metadata(metadata_path)

    if not component_descriptions:
        print("Metadata missing. Exiting.")
    else:
        print(f"Loaded {len(component_descriptions)} components.")
        print("Step 2: Load Jira tickets...")

        jira_keys = get_jira_input()

        if jira_keys and len(jira_keys) > 0:
            print("Step 3: Begin ticket classification...")
            results1 = []
            # Create DataFrame from issue keys
            jira_df = pd.DataFrame({'Issue key': jira_keys})

            for index, row in jira_df.iterrows():
                key_id = str(row.get("Issue key", ""))
                print(f" Processing ticket {index + 1} of {len(jira_df)}")
                resp = get_summary_description(key_id)
                if resp is None:
                    print(f"  Skipping {key_id}: Failed to fetch ticket details.")
                    continue
                response_data = resp.json()
                fields = response_data.get('fields', {})

                # AI classification
                Summary = fields.get('summary', '') or ''
                Description = fields.get('description', '') or ''
                results = []

                # Proceed with AI classification
                print(f" Classifying ticket {key_id}...")
                messages = [
        {"summary": Summary, "description": Description}
        ]
                predictions = classify_ticket(key_id, component_descriptions, messages)
                if predictions is None:
                    print(f"  Skipping ticket {key_id} due to LLM failure.")
                    continue
                pred, reasons = [], []

                # Find component with highest confidence score
                # Priority list: interface/trigger components that should be analyzed first
                trigger_components = ['webui', 'webpa', 'tr-069', 'tr069', 'snmp', 'xconf', 'cli']

                highest_conf_component = None
                highest_conf_score = 0

                # Store trigger component if found
                trigger_component = None
                trigger_conf_score = 0

                # Store XB10/XER10 device component if found
                device_component = None
                device_conf_score = 0

                for match in predictions:
                    comp = match.get("component", "").lower().strip()
                    conf = float(match.get("confidence", 0) or 0)
                    reason = match.get("reason", "No reason provided.")

                    results.extend([
                        "*component:*", comp,
                        "*confidence:*", f"{str(round(conf, 2))}",
                        "*reason:*", reason,
                        ""  # empty line
                    ])
                    pred.append(f"{comp} - {str(round(conf, 2))}")

                    # Check if this is XB10 or XER10 device component
                    if 'xb10' in comp or 'xer10' in comp:
                        if conf > device_conf_score:
                            device_conf_score = conf
                            device_component = comp

                    # Check if this is a trigger/interface component
                    if any(trigger in comp for trigger in trigger_components):
                        if conf > trigger_conf_score:
                            trigger_conf_score = conf
                            trigger_component = comp

                    # Track highest confidence component (fallback)
                    if conf > highest_conf_score:
                        highest_conf_score = conf
                        highest_conf_component = comp

                # Priority 1: XB10/XER10 device component if strongly identified (>= 0.9)
                if device_component and device_conf_score >= 0.9:
                    highest_conf_component = device_component
                # Priority 2: Trigger component only if its confidence EXCEEDS the current highest
                elif trigger_component and trigger_conf_score > highest_conf_score:
                    highest_conf_component = trigger_component

                github_repo = lookup_github_component(highest_conf_component) if highest_conf_component else None

                results1.append({
                    "Prediction summary": "\n".join(pred),
                    "Predicted Components": "\n".join(results),
                    "Assigned Component": highest_conf_component,
                    "GitHub Repo": github_repo,
                })

            # Create predictions DataFrame after all tickets processed
            output_df = jira_df.copy()
            if results1:
                predictions_df = pd.DataFrame(results1)
                output_df = pd.concat([jira_df, predictions_df], axis=1)

                # Export assignment results to CSV
                csv_output = output_df[['Issue key', 'Assigned Component', 'GitHub Repo']].copy()
                csv_output.to_csv('assignment_results.csv', index=False)
                print(f"\n Assignment results saved to assignment_results.csv")
                print(csv_output.to_string())

            print(f"\n Classification complete.")