import requests
import json
import os

URL = "http://127.0.0.1:8000/chat"

def test_query(query, model="gemini-2.5-flash"):
    payload = {
        "messages": [{"role": "user", "content": query}],
        "model": model,
        "temperature": 0.1
    }
    print(f"\n--- QUERY: {query} ---")
    resp = requests.post(URL, json=payload)
    if resp.status_code == 200:
        data = resp.json()
        print(f"MODEL: {data.get('used_model')}")
        print(f"PLAN: {json.dumps(data.get('plan'), indent=2)}")
        print(f"AUDIT: {json.dumps(data.get('audit'), indent=2)}")
        print(f"SOURCES: {len(data.get('sources', []))}")
        print(f"CONTENT: {data.get('content')[:500]}...")
    else:
        print(f"ERROR: {resp.status_code} - {resp.text}")

if __name__ == "__main__":
    # Test Iterative Research + Hallucination Audit
    test_query("What are the specific model specifications for the ARIMA variants discussed in the canon papers?")
    
    # Test Synthesis Mode
    test_query("Synthesize the evolution of time-series modeling approaches across all papers in the library.")
