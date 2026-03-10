#!/bin/bash
# Monitor winnie-v7 fine-tune and deploy when done
set -e
cd ${EDITH_DATA_ROOT:-.}
export $(grep OPENAI_API_KEY .env)

JOB_ID="ftjob-V57HnsdC3qgTltOgfu3nSESU"
echo "Monitoring winnie-v7: $JOB_ID"

WAIT=30
MAX_CHECKS=180  # 90 minutes
CHECK=0

while [ $CHECK -lt $MAX_CHECKS ]; do
    RESULT=$(curl -s --max-time 15 "https://api.openai.com/v1/fine_tuning/jobs/$JOB_ID" \
      -H "Authorization: Bearer $OPENAI_API_KEY" 2>/dev/null)
    
    STATUS=$(echo "$RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status','unknown'))" 2>/dev/null)
    ELAPSED=$((CHECK * WAIT))
    MINS=$((ELAPSED / 60))
    echo "[${MINS}m] $STATUS"
    
    if [ "$STATUS" = "succeeded" ]; then
        FT_MODEL=$(echo "$RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('fine_tuned_model',''))" 2>/dev/null)
        echo ""
        echo "✅ SUCCEEDED: $FT_MODEL"
        
        # Deploy
        sed -i.bak "s|^WINNIE_OPENAI_MODEL=.*|WINNIE_OPENAI_MODEL=$FT_MODEL|" .env
        echo "✅ .env updated"
        
        # Quick eval
        export $(grep OPENAI_API_KEY .env)
        ANSWER=$(curl -s --max-time 30 https://api.openai.com/v1/chat/completions \
          -H "Authorization: Bearer $OPENAI_API_KEY" \
          -H "Content-Type: application/json" \
          -d "{\"model\":\"$FT_MODEL\",\"messages\":[{\"role\":\"system\",\"content\":\"You are Winnie.\"},{\"role\":\"user\",\"content\":\"What does Acemoglu and Robinson 2006 argue?\"}],\"max_tokens\":200}" 2>/dev/null | python3 -c "import sys,json; print(json.load(sys.stdin)['choices'][0]['message']['content'])" 2>/dev/null)
        echo "Quick eval: $ANSWER"
        
        # Commit
        git add .env training/finetune_job_v7.json 2>/dev/null
        git commit -m "deploy: winnie-v7 ($FT_MODEL) - 3092 examples, 17 Anki decks" 2>/dev/null || true
        
        echo ""
        echo "🎓 WINNIE v7 IS LIVE"
        exit 0
    fi
    
    if [ "$STATUS" = "failed" ] || [ "$STATUS" = "cancelled" ]; then
        echo "❌ $STATUS"
        echo "$RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('error',''))" 2>/dev/null
        exit 1
    fi
    
    CHECK=$((CHECK + 1))
    sleep $WAIT
done

echo "❌ Timed out"
exit 1
