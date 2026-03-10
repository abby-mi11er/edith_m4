import os
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

API_KEY = os.environ.get("GOOGLE_API_KEY")
STORE_ID = os.environ.get("EDITH_STORE_ID")

if not API_KEY or not STORE_ID:
    print("Missing keys")
    exit(1)

client = genai.Client(api_key=API_KEY, http_options={"api_version": "v1alpha"})

def test_generate_with_tool():
    print(f"Testing generation with store: {STORE_ID}")
    
    # Define tool for file search
    tool = types.Tool(
        google_search_retrieval=None, # Explicitly not web
        code_execution=None,
        function_declarations=None
    )
    
    # There isn't a direct "file_search" tool in the high-level types.Tool usually?
    # It might be passed differently.
    # Let's try raw config or see if the SDK supports it.
    
    # Attempt 1: Using 'tools' in generate_content with resource reference
    try:
        # Note: In some versions, it's semantic_retriever or similar.
        # But 'file_search' is the specific one for 'File Search' stores.
        # Let's try to construct a tool manually if types doesn't have it.
        
        # Actually, let's look at what sync script used. It used client.file_search_stores.
        pass
    except Exception as e:
        print(f"Setup error: {e}")

    # Querying the store directly to content (AQA style)
    try:
        print("Attempting AQA / Semantic Search...")
        # Current v1 SDK might access it via models.generate_answer?
        # Or simply generate_content with tool.
        
        # Try finding the tool structure
        tool_struct = {
            "retrieval": {
                "vertex_ai_search": {
                    "datastore": STORE_ID
                }
            }
        }
        # Wait, that's Vertex. This is AI Studio (Gemini API).
        
        # For AI Studio, it is usually implicit or via 'tools'.
        # Let's try the simple generate_answer if it exists.
        
        # If generate_answer exists:
        if hasattr(client.models, "generate_answer"):
            resp = client.models.generate_answer(
                model="gemini-2.5-flash",
                contents="What is in the vault?",
                answer_style="ABSTRACTIVE",
                safety_settings=[],
                inline_passages=None,
                semantic_retriever=types.SemanticRetrieverConfig(
                     source=STORE_ID,
                     query="What is in the vault?"
                )
            )
            print("Generate Answer Result:", resp)
            return

    except Exception as e:
        print(f"AQA Error: {e}")

    # Attempt 2: Generate Content with output_mode
    try:
        print("Attempting Generate Content with Tool...")
        # The store might be a 'corpus' or 'store'.
        
        # Correct way for File Search in recent SDK:
        # tool = types.Tool(google_search_retrieval=...) is for web.
        # Check if 'retrieval' is an option.
        
        # Let's try to inspect the client
        print(dir(types.Tool))
    except Exception as e:
        print(e)

if __name__ == "__main__":
    test_generate_with_tool()
