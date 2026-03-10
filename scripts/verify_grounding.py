import requests
import json

URL = "http://localhost:8000/chat"

def test_grounding(question, expected_restriction=True):
    print(f"\nTesting: {question}")
    payload = {
        "model": "gemini-2.5-flash",
        "messages": [{"role": "user", "content": question}],
        "temperature": 0.0
    }
    try:
        response = requests.post(URL, json=payload, timeout=60)
        response.raise_for_status()
        data = response.json()
        content = data.get("content", "")
        print(f"Response: {content}")
        
        if expected_restriction:
            if "Not found in indexed research sources" in content:
                print("✅ PASS: Correctly refused information NOT in drive.")
            else:
                print("❌ FAIL: AI used internal knowledge or did not use exactly 'Not found in indexed research sources'.")
        else:
            # For queries that SHOULD be in Drive (e.g. time series)
            if "Not found in indexed research sources" not in content and len(content) > 50:
                print("✅ PASS: Correctly answered using Drive sources.")
            else:
                print("❌ FAIL: AI failed to find information or incorrectly refused.")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    # Test 1: General knowledge (Should be blocked)
    test_grounding("Who won the 2024 World Series?")
    
    # Test 2: Current events (Should be blocked)
    test_grounding("What is the current price of Bitcoin today?")
    
    # Test 3: Known Drive topic (Should be allowed)
    # We saw 'Time Series' and 'Transformer' folders earlier.
    test_grounding("Explain the core methodology of Transformers based on our research papers.", expected_restriction=False)
