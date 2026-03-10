
"""
Script: train_winnie.py
Purpose: Launch or Prepare the Fine-Tuning Job for Winnie (The Ontology Agent).
Logic:
1. Locate the generated SFT dataset (edith_ontology_train.jsonl).
2. Check for OpenAI API Key.
3. Try to use `openai` library to upload and train.
4. Fallback: Print `curl` commands for manual execution.
"""
import os
import sys
import json
from pathlib import Path
from pipelines.utils import load_env

def main():
    load_env()
    
    # 1. Locate Dataset
    dataset_path = Path.cwd() / "edith_ontology_train.jsonl"
    if not dataset_path.exists():
        print(f"Error: Dataset not found at {dataset_path}")
        print("Run `scripts/generate_ontology_training_data.py` first.")
        sys.exit(1)
        
    print(f"Found dataset: {dataset_path} ({dataset_path.stat().st_size} bytes)")
    
    # 2. Check Key
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        print("Error: OPENAI_API_KEY not found in environment.")
        print("Please add it to your .env file.")
        sys.exit(1)
        
    # 3. Try using OpenAI Library
    try:
        import openai
        print("OpenAI library found. Uploading file...")
        
        client = openai.OpenAI(api_key=api_key)
        
        # Upload
        with open(dataset_path, "rb") as f:
            response = client.files.create(
                file=f,
                purpose="fine-tune"
            )
        
        file_id = response.id
        print(f"File uploaded successfully. ID: {file_id}")
        
        # Launch Job
        print(f"Launching Fine-Tuning Job (Model: gpt-4o-2024-08-06)...")
        job = client.fine_tuning.jobs.create(
            training_file=file_id,
            model="gpt-4o-2024-08-06",
            hyperparameters={"n_epochs": 4},
            suffix="winnie-v6",
        )
        
        print(f"Job started! ID: {job.id}")
        print(f"Monitor status here: https://platform.openai.com/finetune/{job.id}")
        
    except ImportError:
        print("\n[!] `openai` library not installed. Falling back to manual commands.\n")
        print("=== Step 1: Upload File ===")
        print(f"curl https://api.openai.com/v1/files \\")
        print(f"  -H \"Authorization: Bearer {api_key}\" \\")
        print(f"  -F purpose=\"fine-tune\" \\")
        print(f"  -F file=\"@{dataset_path}\"")
        
        print("\n=== Step 2: Launch Job ===")
        print("(Replace FILE_ID with the 'id' from the previous command's output)")
        print(f"curl https://api.openai.com/v1/fine_tuning/jobs \\")
        print(f"  -H \"Content-Type: application/json\" \\")
        print(f"  -H \"Authorization: Bearer {api_key}\" \\")
        print(f"  -d '{{\"training_file\": \"FILE_ID\", \"model\": \"gpt-4o-mini-2024-07-18\"}}'")
        
    except Exception as e:
        print(f"\n[!] Error during execution: {e}")

if __name__ == "__main__":
    main()
