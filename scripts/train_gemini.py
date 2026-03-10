#!/usr/bin/env python3
"""
Train Gemini (Winnie-G): Submit fine-tuning job to Google Gemini API.
Requires OAuth2 credentials (Client ID + Secret) for tuning access.
"""
import os
import json
import subprocess
import webbrowser
from pathlib import Path
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import urllib.request

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env")
except ImportError:
    pass

CLIENT_ID = os.environ.get("GOOGLE_OAUTH2_CLIENT_ID", "")
CLIENT_SECRET = os.environ.get("GOOGLE_OAUTH2_CLIENT_SECRET", "")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
REDIRECT_URI = "http://localhost:8090"
SCOPES = "https://www.googleapis.com/auth/generative-language.tuning"

TOKEN_FILE = Path(__file__).parent.parent / ".gemini_token.json"


def get_oauth_token():
    """Get OAuth2 access token via browser-based flow."""
    
    # Check for cached token
    if TOKEN_FILE.exists():
        token_data = json.loads(TOKEN_FILE.read_text())
        # Simple check - if we have a refresh token, use it
        if "refresh_token" in token_data:
            new_token = refresh_access_token(token_data["refresh_token"])
            if new_token:
                return new_token
    
    # Start OAuth flow
    auth_url = (
        f"https://accounts.google.com/o/oauth2/v2/auth?"
        f"client_id={CLIENT_ID}&"
        f"redirect_uri={REDIRECT_URI}&"
        f"response_type=code&"
        f"scope={SCOPES}&"
        f"access_type=offline&"
        f"prompt=consent"
    )
    
    print(f"\n{'='*60}")
    print("Opening browser for Google OAuth2 authorization...")
    print(f"{'='*60}")
    print(f"\nIf browser doesn't open, visit:\n{auth_url}\n")
    
    # Capture the auth code via local server
    auth_code = None
    
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            nonlocal auth_code
            query = parse_qs(urlparse(self.path).query)
            auth_code = query.get("code", [None])[0]
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b"<html><body><h1>Authorization successful!</h1><p>You can close this tab and return to the terminal.</p></body></html>")
        
        def log_message(self, format, *args):
            pass  # Suppress logs
    
    webbrowser.open(auth_url)
    server = HTTPServer(("localhost", 8090), Handler)
    server.handle_request()  # Wait for one request
    
    if not auth_code:
        print("ERROR: No auth code received.")
        return None
    
    # Exchange code for tokens
    token_payload = json.dumps({
        "code": auth_code,
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "redirect_uri": REDIRECT_URI,
        "grant_type": "authorization_code"
    }).encode()
    
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=token_payload,
        headers={"Content-Type": "application/json"}
    )
    
    with urllib.request.urlopen(req) as resp:
        token_data = json.loads(resp.read())
    
    # Cache tokens
    TOKEN_FILE.write_text(json.dumps(token_data, indent=2))
    print(f"Token cached at {TOKEN_FILE}")
    
    return token_data.get("access_token")


def refresh_access_token(refresh_token: str) -> str:
    """Refresh the access token using the refresh token."""
    payload = json.dumps({
        "refresh_token": refresh_token,
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "grant_type": "refresh_token"
    }).encode()
    
    try:
        req = urllib.request.Request(
            "https://oauth2.googleapis.com/token",
            data=payload,
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read())
        return data.get("access_token")
    except Exception as e:
        print(f"Token refresh failed: {e}")
        return None


def load_training_data() -> list:
    """Load and convert training data to Gemini tuning format."""
    master_path = Path("edith_master_train.jsonl")
    if not master_path.exists():
        print(f"Training data not found at {master_path}")
        return []
    
    examples = []
    with open(master_path) as f:
        for line in f:
            entry = json.loads(line)
            msgs = entry["messages"]
            # Gemini format: text_input -> output
            text_input = msgs[0]["content"] + "\n\n" + msgs[1]["content"]
            output = msgs[2]["content"]
            examples.append({"text_input": text_input, "output": output})
    
    return examples


def submit_tuning_job(access_token: str, examples: list) -> dict:
    """Submit a tuning job to Gemini API."""
    
    payload = json.dumps({
        "display_name": "winnie-g-v1",
        "base_model": "models/gemini-2.0-flash-001",
        "tuning_task": {
            "hyperparameters": {
                "batch_size": 4,
                "learning_rate_multiplier": 1.0,
                "epoch_count": 3
            },
            "training_data": {
                "examples": {
                    "examples": examples
                }
            }
        }
    }).encode()
    
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/tunedModels",
        data=payload,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json"
        }
    )
    
    try:
        with urllib.request.urlopen(req) as resp:
            result = json.loads(resp.read())
        return result
    except urllib.error.HTTPError as e:
        error_body = e.read().decode()
        print(f"Tuning API error ({e.code}): {error_body}")
        return {"error": error_body}


def check_tuning_status(access_token: str, operation_name: str) -> dict:
    """Check the status of a tuning operation."""
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/{operation_name}",
        headers={"Authorization": f"Bearer {access_token}"}
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Train Gemini (Winnie-G)")
    parser.add_argument("--submit", action="store_true", help="Submit tuning job")
    parser.add_argument("--status", type=str, help="Check tuning job status (operation name)")
    parser.add_argument("--api-key-only", action="store_true", 
                       help="Try with API key instead of OAuth2 (limited)")
    args = parser.parse_args()
    
    if args.submit:
        examples = load_training_data()
        if not examples:
            return
        
        print(f"Loaded {len(examples)} training examples")
        
        if args.api_key_only and GEMINI_API_KEY:
            # Try with API key (may not work for tuning)
            print("Attempting with API key (may require OAuth2)...")
            payload = json.dumps({
                "display_name": "winnie-g-v1",
                "base_model": "models/gemini-2.0-flash-001",
                "tuning_task": {
                    "hyperparameters": {
                        "batch_size": 4,
                        "learning_rate_multiplier": 1.0,
                        "epoch_count": 3
                    },
                    "training_data": {
                        "examples": {
                            "examples": examples[:10]  # Start small
                        }
                    }
                }
            }).encode()
            
            req = urllib.request.Request(
                f"https://generativelanguage.googleapis.com/v1beta/tunedModels?key={GEMINI_API_KEY}",
                data=payload,
                headers={"Content-Type": "application/json"}
            )
            try:
                with urllib.request.urlopen(req) as resp:
                    result = json.loads(resp.read())
                print(json.dumps(result, indent=2))
            except urllib.error.HTTPError as e:
                print(f"API Key method failed ({e.code}): {e.read().decode()}")
                print("\nFalling back to OAuth2 flow...")
                token = get_oauth_token()
                if token:
                    result = submit_tuning_job(token, examples)
                    print(json.dumps(result, indent=2))
        else:
            # OAuth2 flow
            print("Starting OAuth2 authorization flow...")
            token = get_oauth_token()
            if token:
                result = submit_tuning_job(token, examples)
                print(json.dumps(result, indent=2))
                
                if "name" in result:
                    print(f"\nTuning job submitted! Track with:")
                    print(f"  python3 scripts/train_gemini.py --status {result['name']}")
    
    elif args.status:
        token = get_oauth_token()
        if token:
            status = check_tuning_status(token, args.status)
            print(json.dumps(status, indent=2))
    
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
