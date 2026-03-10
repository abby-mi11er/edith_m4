import requests
import json

URL = "http://localhost:8000/chat"

def test_phd_persona():
    payload = {
        "messages": [
            {"role": "user", "content": "Summarize the key theoretical debates in voter mobilization according to the documents in my library. Be detailed and analytical."}
        ],
        "model": "gemini-2.5-flash"
    }
    
    print("Sending request for PhD persona verification...")
    try:
        response = requests.post(URL, json=payload, timeout=60)
        response.raise_for_status()
        data = response.json()
        
        answer = data.get("content", "")
        print("\n=== EDITH RESPONSE ===")
        print(answer)
        print("\n=== METADATA ===")
        print(f"Model: {data.get('used_model')}")
        print(f"Sources: {len(data.get('sources', []))}")
        
        if len(answer) > 500:
            print("\nSUCCESS: Response is substantial and detailed.")
        else:
            print("\nWARNING: Response seems brief.")
            
        if data.get("sources"):
            print("\n=== DEBUG: FIRST SOURCE ===")
            print(json.dumps(data["sources"][0], indent=2))
            
        topics = [s.get("academic_topic") for s in data.get("sources", []) if s.get("academic_topic")]
        if topics:
            print(f"\nFound academic topics in sources: {set(topics)}")
            
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_phd_persona()
