#!/bin/bash
# E.D.I.T.H. Full Module Wiring Verification
# Tests every route group end-to-end

BASE="http://localhost:8001"
PASS=0
FAIL=0
WARN=0

test_route() {
    local group="$1"
    local method="$2"
    local path="$3"
    local data="$4"
    local desc="$5"
    
    if [ "$method" = "GET" ]; then
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$BASE$path" 2>/dev/null)
    else
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 -X POST -H "Content-Type: application/json" -d "$data" "$BASE$path" 2>/dev/null)
    fi
    
    if [ "$HTTP_CODE" = "200" ]; then
        echo "PASS [$group] $method $path -> $HTTP_CODE | $desc"
        PASS=$((PASS+1))
    elif [ "$HTTP_CODE" = "422" ] || [ "$HTTP_CODE" = "400" ]; then
        echo "WARN [$group] $method $path -> $HTTP_CODE (needs params) | $desc"
        WARN=$((WARN+1))
    elif [ "$HTTP_CODE" = "000" ]; then
        echo "FAIL [$group] $method $path -> TIMEOUT | $desc"
        FAIL=$((FAIL+1))
    else
        echo "FAIL [$group] $method $path -> $HTTP_CODE | $desc"
        FAIL=$((FAIL+1))
    fi
}

echo "============================================================"
echo "  E.D.I.T.H. FULL MODULE WIRING VERIFICATION"
echo "============================================================"
echo ""

# Group 1: System
test_route "System" GET "/api/status" "" "System status"
test_route "System" POST "/api/boot" '{}' "Boot sequence"

# Group 2: Chat
test_route "Chat" POST "/chat/stream" '{"message":"test","thread_id":"t1"}' "Chat streaming"
test_route "Chat" POST "/api/feedback" '{"thread_id":"t1","message_id":"m1","feedback":"positive"}' "Feedback"
test_route "Chat" POST "/api/contradictions" '{"answer":"test","sources":[]}' "Contradictions"

# Group 3: Library
test_route "Library" GET "/api/library" "" "List library"

# Group 4: Notes & Export
test_route "Notes" GET "/api/notes" "" "List notes"
test_route "Export" POST "/api/export/latex" '{"content":"test","title":"Test"}' "LaTeX export"
test_route "Export" POST "/api/export/word" '{"content":"test","title":"Test"}' "Word export"

# Group 5: Causal
test_route "Causal" POST "/api/causal/dag" '{"variables":["X","Y"],"edges":[{"from":"X","to":"Y"}]}' "Build DAG"
test_route "Causal" GET "/api/connectome/state" "" "Connectome state"

# Group 6: Cognitive
test_route "Cognitive" GET "/api/cognitive/persona/current" "" "Current persona"

# Group 7: Intelligence & HUD
test_route "Intel" GET "/api/hud/state" "" "HUD state"

# Group 8: Doctor
test_route "Doctor" POST "/api/doctor/diagnose" '{}' "Diagnostics"

# Group 9: Security
test_route "Security" GET "/api/trust/status" "" "Trust status"

# Group 10: Training
test_route "Training" GET "/api/training/status" "" "Training status"
test_route "Training" GET "/api/pipelines/list" "" "Pipeline list"

# Group 11: OpenAlex
test_route "OpenAlex" POST "/api/openalex/search" '{"query":"causal inference"}' "OpenAlex search"

# Group 12: Connectors Hub - ALL status endpoints
test_route "MCL" GET "/api/connectors/hub/status" "" "Hub status (all 16)"
test_route "MCL" GET "/api/connectors/zotero/status" "" "Zotero status"
test_route "MCL" GET "/api/connectors/anthropic/status" "" "Claude status"
test_route "MCL" GET "/api/connectors/perplexity/status" "" "Perplexity status"
test_route "MCL" GET "/api/connectors/consensus/status" "" "Consensus status"
test_route "MCL" GET "/api/connectors/dagitty/status" "" "DAGitty status"
test_route "MCL" GET "/api/connectors/overleaf/status" "" "Overleaf status"
test_route "MCL" GET "/api/connectors/mathpix/status" "" "MathPix status"
test_route "MCL" GET "/api/connectors/stata/status" "" "Stata status"
test_route "MCL" GET "/api/connectors/mendeley/status" "" "Mendeley status"
test_route "MCL" GET "/api/connectors/earth/status" "" "Google Earth status"

# Connectors Hub - action endpoints
test_route "MCL" POST "/api/connectors/similarity/graph" '{"doi":"10.1234/test"}' "Connected Papers"
test_route "MCL" POST "/api/connectors/anthropic/query" '{"prompt":"test"}' "Claude query"
test_route "MCL" POST "/api/connectors/perplexity/verify" '{"claim":"test"}' "Perplexity verify"
test_route "MCL" POST "/api/connectors/consensus/check" '{"claim":"test"}' "Consensus check"
test_route "MCL" POST "/api/connectors/dagitty/dag" '{"variables":["X","Y"],"edges":[{"from":"X","to":"Y"}]}' "DAGitty DAG"
test_route "MCL" POST "/api/connectors/overleaf/push" '{"latex":"test"}' "Overleaf push"
test_route "MCL" POST "/api/connectors/mathpix/ocr" '{"image_path":"test.png"}' "MathPix OCR"
test_route "MCL" POST "/api/connectors/stata/execute" '{"code":"display 1+1"}' "Stata execute"
test_route "MCL" POST "/api/connectors/earth/land-use" '{"lat":52.23,"lon":21.01}' "GEE land-use"
test_route "MCL" POST "/api/connectors/earth/audit" '{"lat":52.23,"lon":21.01,"claim":"test"}' "GEE audit"
test_route "MCL" POST "/api/connectors/earth/counterfactual" '{"lat":52.23,"lon":21.01}' "GEE counterfactual"

# Group 13: Sniper
test_route "Sniper" POST "/api/sniper/extract-dag" '{"paper_text":"This paper uses probit regression to estimate X on Y."}' "Extract DAG"
test_route "Sniper" POST "/api/sniper/sensitivity" '{"treatment":"X","outcome":"Y","controls":["Z"],"strategy":"probit"}' "Sensitivity"
test_route "Sniper" POST "/api/sniper/integrity" '{"paper_text":"study in Warsaw Poland at 52.23 21.01"}' "Integrity"
test_route "Sniper" POST "/api/sniper/defend" '{"paper_text":"We use MLE to estimate education on scores.","n_simulations":50}' "Defender"

# Group 14: Rhythm
test_route "Rhythm" GET "/api/rhythm/states" "" "Rhythm states"

# Group 15: Brain
test_route "Brain" GET "/api/brain/stats" "" "Brain stats"

# Group 16: Search
test_route "Search" POST "/api/search/unified" '{"query":"welfare reform"}' "Unified search"

# Group 17: Forensic
test_route "Forensic" GET "/api/forensic/state" "" "Forensic state"
test_route "Forensic" POST "/api/forensic/sandbox" '{"coefficients":{"bandwidth":0.5}}' "Method sandbox"
test_route "Forensic" GET "/api/drift/report" "" "Semantic drift"

# Group 18: Oracle
test_route "Oracle" GET "/api/oracle/heartbeat/status" "" "Oracle heartbeat"

echo ""
echo "============================================================"
echo "  SUMMARY: PASS=$PASS | WARN=$WARN | FAIL=$FAIL"
echo "============================================================"
