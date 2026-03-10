#!/usr/bin/env python3
"""
Sync local research data (notes, citations, graph nodes) to Notion.

Env:
    NOTION_KEY: Integration token
    NOTION_PAGE_ID: Target page for notes/summaries
    NOTION_DB_ID: Target database for structured research items (optional)
"""

import os
import json
import logging
import requests
from pathlib import Path
from dotenv import load_dotenv

# Setup logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

# Load Env  
def load_app_env():
    candidates = [
        Path(__file__).parent.parent / ".env",
        Path.home() / "Library" / "Application Support" / "Edith" / ".env",
        Path.cwd() / ".env"
    ]
    for p in candidates:
        if p.exists():
            load_dotenv(dotenv_path=p, override=True)
            return

def get_notion_headers():
    token = os.getenv("NOTION_KEY")
    if not token:
        raise ValueError("NOTION_KEY not found in environment.")
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Notion-Version": "2022-06-28"
    }

def create_page(title, body_blocks, parent_page_id=None, database_id=None):
    """Create a new page in Notion."""
    headers = get_notion_headers()
    url = "https://api.notion.com/v1/pages"
    
    payload = {
        "properties": {
            "title": [
                {
                    "text": {
                        "content": title
                    }
                }
            ]
        },
        "children": body_blocks
    }
    
    if database_id:
        payload["parent"] = {"database_id": database_id}
        # Properties format differs for DB items (multiselect, etc), simplified here for title
        payload["properties"] = {
            "Name": {
                "title": [
                    {"text": {"content": title}}
                ]
            }
        }
    elif parent_page_id:
        payload["parent"] = {"page_id": parent_page_id}
    else:
        raise ValueError("Must provide either parent_page_id or database_id")

    resp = requests.post(url, headers=headers, json=payload)
    if resp.status_code != 200:
        logger.error(f"Failed to create page: {resp.status_code} {resp.text}")
        return None
    return resp.json()

def format_markdown_blocks(text):
    """Convert simple markdown text to Notion blocks (paragraph, heading)."""
    blocks = []
    lines = text.split('\n')
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if line.startswith("# "):
            blocks.append({
                "object": "block",
                "type": "heading_1",
                "heading_1": {"rich_text": [{"type": "text", "text": {"content": line[2:]}}]}
            })
        elif line.startswith("## "):
            blocks.append({
                "object": "block",
                "type": "heading_2",
                "heading_2": {"rich_text": [{"type": "text", "text": {"content": line[3:]}}]}
            })
        elif line.startswith("- "):
            blocks.append({
                "object": "block",
                "type": "bulleted_list_item",
                "bulleted_list_item": {"rich_text": [{"type": "text", "text": {"content": line[2:]}}]}
            })
        else:
             blocks.append({
                "object": "block",
                "type": "paragraph",
                "paragraph": {"rich_text": [{"type": "text", "text": {"content": line}}]}
            })
    return blocks

def sync_research_note(title, content):
    """Sync a specific research note/summary to Notion."""
    load_app_env()
    page_id = os.getenv("NOTION_PAGE_ID")
    db_id = os.getenv("NOTION_DB_ID")
    
    target_id = page_id
    use_db = False
    
    # Heuristic: Prefer DB if available, else Page
    if db_id:
        use_db = True
    elif not page_id:
        logger.error("No NOTION_PAGE_ID or NOTION_DB_ID configured.")
        return False
        
    blocks = format_markdown_blocks(content)
    
    logger.info(f"Syncing '{title}' to Notion...")
    res = create_page(title, blocks, parent_page_id=page_id if not use_db else None, database_id=db_id if use_db else None)
    
    if res:
        logger.info(f"Successfully created Notion page: {res.get('url')}")
        return True
    return False

def pull_notion_pages(target_dir: Path) -> int:
    """
    Pull pages from the configured Notion DB/Page and save as Markdown.
    Strategy: Query DB or Page children, convert blocks to MD, save to target_dir.
    """
    load_app_env()
    db_id = os.getenv("NOTION_DB_ID")
    page_id = os.getenv("NOTION_PAGE_ID")
    headers = get_notion_headers()
    
    if not (db_id or page_id):
        logger.error("No NOTION_DB_ID or NOTION_PAGE_ID configured.")
        return 0

    target_dir.mkdir(parents=True, exist_ok=True)
    pages_to_process = []
    
    # 1. Query Database
    if db_id:
        url = f"https://api.notion.com/v1/databases/{db_id}/query"
        resp = requests.post(url, headers=headers, json={"page_size": 100})
        if resp.status_code == 200:
            pages_to_process.extend(resp.json().get("results", []))
            
    # 2. Query Page Children (if simple page is the root)
    # (Skipped for brevity, focusing on DB structure for Research OS)
    
    count = 0
    for page in pages_to_process:
        # Extract Title
        props = page.get("properties", {})
        title = "Untitled"
        for key, val in props.items():
            if val["type"] == "title" and val["title"]:
                title = val["title"][0]["text"]["content"]
                break
        
        safe_title = "".join(c for c in title if c.isalnum() or c in (' ', '-', '_')).strip()
        if not safe_title: safe_title = f"notion_page_{page['id']}"
             
        # Fetch Blocks
        blocks_url = f"https://api.notion.com/v1/blocks/{page['id']}/children"
        blocks_resp = requests.get(blocks_url, headers=headers)
        if blocks_resp.status_code != 200: continue
            
        # Convert to MD
        md = f"# {title}\n\nsource_url: {page.get('url')}\nType: Notion Page\n\n"
        for b in blocks_resp.json().get("results", []):
            btype = b.get("type")
            if btype in b:
                # Simple text extraction for common blocks
                rich_text = b[btype].get("rich_text", [])
                txt = "".join([t["plain_text"] for t in rich_text])
                if btype == "paragraph": md += f"{txt}\n\n"
                elif btype.startswith("heading_"): md += f"{'#' * int(btype[-1])} {txt}\n\n"
                elif btype == "bulleted_list_item": md += f"- {txt}\n"
        
        (target_dir / f"{safe_title}.md").write_text(md, encoding="utf-8")
        count += 1
        
    return count

if __name__ == "__main__":
    # Test run
    # sync_research_note("Test Note from Edith", "# Hello Notion\nThis is a test sync.")
    pass
