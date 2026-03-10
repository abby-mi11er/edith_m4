# What E.D.I.T.H. Is and Everything She Can Do

## The Big Picture

E.D.I.T.H. — Enhanced Digital Intelligence for Thesis and Heuristics — is a private, local-first AI research platform built specifically for academic political science. She lives on your Mac and pairs with a physical Thunderbolt drive called the Bolt, which acts as her portable brain. Together, they form a sovereign research system where no data ever touches the cloud, no company can see your work, and no internet outage can stop you from accessing your library.

At the center of E.D.I.T.H. is Winnie, a fine-tuned AI assistant who has been trained on your specific research domain — American political institutions, welfare policy, causal inference, and MLE methodology. Winnie is not a generic chatbot. She has been sharpened through hundreds of training examples drawn from your dissertation work, your coursework, and your reading. She understands the difference between a well-identified regression and a poorly specified one, she knows the names and arguments of the scholars in your field, and she gets better every night through an automated sharpening loop that learns from your corrections.

E.D.I.T.H. is built as a two-piece system. The Engine — all the application code, the AI models, the Python runtime, and the React user interface — lives on your Mac's internal SSD, which reads at 7.4 gigabytes per second. This means the app launches instantly and every panel switch is instantaneous. The Soul — all your personal data, including your indexed papers, your vector database, your training logs, your Stata datasets, your research notes, and your knowledge graph — lives on the Bolt drive, connected via Thunderbolt 4 at 40 gigabits per second. The app will not start without the Bolt plugged in. When you unplug it, there is zero personal data left on the Mac. You carry your entire research brain in your pocket.

---

## The Arctic Crystal Visual Identity

E.D.I.T.H.'s interface is called Arctic Crystal Light Mode. It is not a dark theme with harsh contrasts — it is an "Obsidian-to-Arctic" design language inspired by high-end architectural studios. The UI uses glassmorphism throughout, meaning panels have semi-transparent backgrounds with a 25-pixel background blur that lets the underlying content show through as a soft, frosted layer. The accent color is Cobalt Blue (#0047FF), used for active states, links, the Soul Gauge pulse, and interactive highlights. Typography is set in the Inter font family at carefully chosen weights to maintain readability across 30 panels. The overall effect is a clean, luminous workspace that reduces eye strain during ten-hour dissertation marathons — a critical consideration when your daily workflow involves reading dozens of dense methodology papers.

---

## Hardware: The M4 Pro Advantage

E.D.I.T.H. is designed to exploit Apple Silicon to its limits. On an M4 Pro Mac, the hardware provides three specific advantages that make the system dramatically faster than any cloud-based alternative.

The Neural Processing Unit runs at 38 TOPS (trillions of operations per second). This powers the background systems — Sniper methodology audits, Dream Engine insights, and the Subconscious Linker's paper correlation scans — without slowing down your user interface. The NPU handles inference on local models while the CPU and GPU stay free for the frontend and Stata.

The Unified Memory Architecture provides 273 gigabytes per second of memory bandwidth. This is what allows E.D.I.T.H. to swap between Winnie and Gemini models instantly — a technique called speculative decoding — making the dual-brain architecture feel like a single, seamless mind. When you ask a question, both models load into unified memory simultaneously, run inference in parallel, and the judge function compares results, all within the time it takes you to finish reading the previous answer.

The Thunderbolt 4 interface to the Bolt drive sustains 40 gigabits per second, which is fast enough to treat the external drive as Extended High-Bandwidth Memory rather than mere storage. ChromaDB can perform speculative retrieval — pre-fetching 500 or more relevant paper chunks into unified memory while you are still typing your query — because the Bolt's read speed exceeds what most systems achieve from their internal drives.

---

## The AI Core

### Winnie — Your Research Partner

Winnie is a dual-brain AI. She runs on two models simultaneously: a fine-tuned OpenAI model (GPT-4o-mini, specifically trained as "winnie-v1" on your political science data) and Google's Gemini Flash model. When you ask a question, both models generate an answer. A judge function compares the two responses, checks for agreement, and returns the best one. If they disagree, the system logs the disagreement for later review as training data. Over time, this dual-brain architecture means Winnie gets the precision of a fine-tuned specialist and the breadth of a large foundation model.

Winnie has a persona. She is not a generic assistant — she has been trained to respond as a knowledgeable political science colleague. She writes in an academic register when appropriate, she cites sources, and she pushes back when your reasoning has gaps. She can operate in three modes: Research mode, where she focuses on finding and synthesizing literature; Analysis mode, where she breaks down arguments, methods, and evidence; and Synthesis mode, where she drafts paragraphs and pulls threads together for your writing.

### Grounded Retrieval

Every answer Winnie gives can be grounded. This means that when she makes a claim — "Smith (2019) argues that welfare stigma reduces take-up rates" — she is not hallucinating. She is pulling that from a specific chunk of a specific document in your ChromaDB vector store. The grounding system works like this: your question gets converted into a vector embedding, ChromaDB searches for the most similar chunks across your entire indexed library, the top matches get injected into Winnie's context window, and she synthesizes an answer that cites the actual sources. You can trace any claim back to the exact paragraph of the exact paper.

### The Sharpening Loop

Every night, E.D.I.T.H. runs an automated improvement cycle. The overnight sharpening script collects everything from the day — your corrections to Winnie's answers, new papers you indexed, notes you wrote, queries where Winnie underperformed — and uses that data to generate new training examples. These get formatted into JSONL files and stored in the Brain folder on the Bolt. Periodically, these training files are uploaded to OpenAI to fine-tune the next version of Winnie. The result is that Winnie literally gets smarter every day, specializing more and more in your exact research niche.

### The Committee

For high-stakes questions — like analyzing a complex causal model or reviewing a methods section — E.D.I.T.H. can convene a committee. This calls multiple AI models (Winnie, Gemini, and optionally Claude via Anthropic) and has them each produce an independent answer. A consensus function then identifies points of agreement and flags points of disagreement. This is particularly powerful for methodology review, where one model might catch a flaw the others miss.

### The Method-to-Code Bridge (Vibe Coder)

Winnie does not just talk about statistics — she translates methodology directly into executable code. This is the Vibe Coder capability. You describe what you want in natural language — "Run a probit model with Heckman selection correction on the SNAP enrollment data, where the selection equation includes income, race, and state fixed effects" — and Winnie produces three things in sequence.

First, she renders the formal mathematical specification. For a probit with selection, she would display the log-likelihood function in LaTeX so you can verify the logic before any code is written. Second, she generates an optimized Stata .do file (or R script) that implements that exact specification, with proper variable naming, robust standard errors, and diagnostic checks included. Third, she sends the script to your local Stata installation for execution and returns the results inline, formatted as a readable regression table.

The key insight is the verification step. Winnie does not skip from natural language to code. She stops at the mathematics to let you check that the model she is about to estimate is the one you actually want. If the likelihood function is wrong, you catch it before wasting compute time. This is particularly important for MLE specifications, where a misspecified likelihood produces plausible but meaningless results.

---

## The Research Panels

### Chat

This is where you spend most of your time. You type questions in natural language and Winnie responds with sourced, grounded answers drawn from your indexed library. You can ask things like "What are the main criticisms of Heckman's selection model in welfare studies?" and get a synthesized answer with citations to specific papers in your collection. You can drag and drop PDFs directly into the chat to index them instantly. The chat supports streaming responses (you see the answer appear word by word), markdown formatting with LaTeX equation rendering, and code blocks for when Winnie generates analysis scripts. Every conversation is saved and searchable.

### Library

Your complete document collection. Every PDF, paper, and text file you've ever indexed into E.D.I.T.H. appears here with its full metadata — title, authors, publication date, journal, abstract, and the number of vector chunks it was split into. You can search across your library by keyword, filter by date range or source, and click any document to open it in the Document Viewer. The Library reads from the Bolt drive, so it's the same collection no matter which Mac you're on.

### Discover (OpenAlex)

OpenAlex indexes over 250 million academic works — every paper with a DOI, across every discipline. The Discover panel connects directly to this database, letting you search the entire academic literature from inside E.D.I.T.H. You type a query, and it returns papers with titles, abstracts, citation counts, author information, and publication details. When you find a paper you want, you can add it to your library with one click. Discover also shows citation networks — who cited this paper and what papers it references — so you can trace intellectual lineages. If you have an OpenAlex API key, you get 100,000 requests per day; without one, you get 10 per second and that's still more than enough.

### Atlas (Knowledge Graph)

The Atlas is a visual map of everything you know. It takes all the entities extracted from your research — scholars, theories, methods, datasets, policy programs — and displays them as an interactive network graph. Papers are connected by citations, concepts are connected by co-occurrence, and scholars are connected by collaboration. You can zoom in to see the micro-structure of a specific debate (like the different camps in the welfare stigma literature) or zoom out to see the macro-structure of your entire field. The graph is built from CrossRef DOI lookups, Semantic Scholar citation data, and entity extraction from your indexed documents.

### Map (Geospatial)

The Map panel connects to Google Earth Engine and overlays research data geographically. If you're studying welfare policy variations across U.S. states, you can visualize them on a map. If you're looking at land use changes for a policy evaluation, you can pull satellite imagery. The panel supports geocoded paper locations (where was this research conducted?), policy coverage maps, and demographic overlays.

### Notes

A built-in research notebook. You create notes with titles and tags, write in Markdown, and they save automatically to the Bolt drive. What makes these notes special is that Winnie can read them. If you write a note saying "I think the identification strategy in Johnson (2021) is flawed because they didn't account for state-level variation," Winnie will know that when you later ask about Johnson's paper. Your notes become part of Winnie's context.

### Datasets

Shows all the data files in your Stata_Work directory on the Bolt — .dta files, .csv files, log files from previous analyses. You can see file sizes, modification dates, and preview basic summary statistics. This panel is your data inventory, so you always know what datasets are available for analysis.

### Runs

A log of every computational task E.D.I.T.H. has executed. Every training run, every indexing job, every overnight sharpening cycle, every Stata execution appears here with its status (running, completed, failed), duration, and output. If an indexing job failed because a PDF was corrupted, you'll see the error here. If a sharpening run produced 47 new training examples, you'll see the count. You can retry failed runs directly from this panel.

### Tools

A collection of research utilities:

- **OCR** uses MathPix to scan equations, tables, and figures from PDFs and convert them into LaTeX or structured data. If a paper has a complex equation you want to reproduce, point the OCR at it and get clean LaTeX in seconds.
- **Literature Map** generates citation maps for any paper — showing what it cites, what cites it, and the broader citation neighborhood. This is powered by Connected Papers and Semantic Scholar.
- **Scrape Citations** extracts the entire reference list from a PDF and cross-references each citation against OpenAlex and CrossRef to find DOIs and full metadata.
- **Quantize** compresses ML models for faster local inference on Apple Silicon.
- **Speculative Indexing** predicts which papers you'll need next based on your recent queries and pre-indexes them from OpenAlex, so they're ready before you ask.
- **Study Mode** tracks focused research sessions, timing how long you spend in deep work and logging what you accomplished.

### Sniper (Forensic Methodology Audit)

This is one of E.D.I.T.H.'s most distinctive tools. You feed Sniper a published paper, and it performs a forensic audit of the methodology. It extracts the paper's causal claims, identifies the statistical methods used, maps the implied DAG (directed acyclic graph), and checks whether the identification strategy actually supports the conclusions. Sniper can catch things like: the paper claims a causal effect but only ran an OLS regression without addressing endogeneity; the paper uses an instrument that fails the exclusion restriction; the paper's MLE is misspecified because they assumed normality without testing it. This is the tool you use before citing a paper in your dissertation — to make sure you're building on solid ground.

### Forensic Workbench

While Sniper does quick one-paper audits, the Forensic Workbench is for extended multi-document investigations. You can lay out several papers side by side, compare their methods sections, trace contradictions in their findings, and build a formal audit trail. If Paper A says X and Paper B says the opposite, the Workbench helps you figure out why — different data? different specifications? different time periods? This is where you do the deep comparative methodology work that goes into a good dissertation literature review.

### Causal Lab

An interactive workspace for building and testing causal models. It connects to DAGitty (a tool for drawing and analyzing directed acyclic graphs) and lets you visually construct your causal model — specifying which variables are treatments, which are outcomes, which are confounders, and which are mediators. Once you have a DAG, the Causal Lab checks whether your proposed statistical strategy (matching, IV, difference-in-differences, regression discontinuity) can actually identify the effect you're trying to estimate. It also runs simulation-based counterfactuals: "What would happen if we changed this assumption?"

### Socratic Chamber

A structured debate tool for strengthening your arguments. You state a thesis — something like "Welfare stigma is the primary driver of SNAP under-enrollment" — and E.D.I.T.H. takes both the defense and the prosecution. She steelmans your argument (makes the strongest possible case for it) and then attacks it (identifies the best counterarguments). This forces you to confront every weakness in your position before your committee does. The Socratic Chamber also generates practice questions — the kind of sharp, probing questions an examiner might ask during your defense.

### Mission Map

For complex, multi-step research tasks. Instead of manually searching, reading, auditing, and writing, you define a mission — "Find all papers on welfare stigma published since 2018 that use MLE, audit their methods, flag any with identification problems, and draft a two-paragraph summary of the methodological landscape." The Mission Map breaks this into discrete steps, executes each one (searching OpenAlex, pulling papers, running Sniper audits, drafting text), and shows progress in real time. You can pause a mission, add steps, or redirect it mid-stream.

### Oracle

The predictive analysis panel. Oracle looks at the patterns in your research — what topics you're working on, what methods you're using, what papers you've been reading — and suggests what to look at next. It might say "You've read extensively on welfare stigma but nothing on administrative burden theory, which is closely related" or "Three new papers on MLE specification testing were published this month." It's Winnie being proactive.

### Cognitive

For questions that require multi-step reasoning. Instead of a single response, Cognitive breaks the answer into an explicit chain of thought: define the concept, examine the existing evidence, consider methodological alternatives, identify gaps, and synthesize a conclusion. Each step is visible and editable, so you can redirect the reasoning if it goes off track.

### Neural HUD

A real-time heads-up display showing E.D.I.T.H.'s internal state. It visualizes the eight cognitive streams running in the background: the dream engine (generating background insights), the subconscious linker (finding unexpected connections between papers), the metabolic monitor (tracking system resources), the horizon scanner (watching for new publications), the sovereign certifier (verifying data integrity), the method-to-code bridge (translating statistical methods into Stata/R code), the Socratic reviewer (continuously challenging conclusions), and the mirror drafter (drafting paragraphs in the background). Most of these run silently, but the Neural HUD lets you see what E.D.I.T.H. is thinking even when you haven't asked.

### Doctor

System diagnostics. Doctor shows the health of every component: Is the backend running? Is ChromaDB loaded? How many vectors are in the index? Are the connectors authenticated? How much disk space is left on the Bolt? What's the latency to each API? If something is broken, Doctor tells you exactly what and suggests a fix. It also runs periodic self-checks and reports the results.

### Security

Your security dashboard. It shows active sessions, recent API calls, whether Ghost Protocol is armed, and the status of your encryption. You can trigger a manual data wipe, rotate API keys, or review the audit log of every external request E.D.I.T.H. has made. This panel is how you verify that your privacy posture is intact.

### Trust Center

Goes deeper than Security. The Trust Center shows your formal Data Processing Agreement (what data goes where and why), a complete audit log of external API calls with timestamps and payloads, hardware attestation (verifying the integrity of your Mac's secure enclave), and a logic trace for any answer Winnie gave — so you can see exactly which documents she used and how she arrived at her conclusion.

### Settings (Connectors Hub)

The configuration center. The most important section is the Connectors Hub, which shows every external service E.D.I.T.H. can connect to:

- **Anthropic (Claude)** — second-opinion AI for committee consensus
- **New York Times** — policy news search, top stories, trending articles
- **Mendeley** — bibliographic library sync (requires OAuth)
- **MathPix** — equation and table OCR from PDFs
- **Notion** — export research to your Notion workspace
- **OpenAlex** — 250 million academic works
- **Stata** — statistical analysis execution
- **R** — statistical analysis execution
- **Google Earth Engine** — satellite and geospatial data
- **Semantic Scholar** — citation data and paper search
- **CrossRef** — DOI resolution and citation graphs
- **Connected Papers** — visual citation maps
- **DAGitty** — causal DAG builder
- **LegiScan** — legislative data and bill tracking

Each connector shows its status (connected, not configured, error), and you can enter or update API keys directly in the Settings panel. Settings also lets you customize your theme (Arctic Crystal Light Mode), font preferences, default export format, and keyboard shortcuts.

### Inspector

Not a tab but a side panel. When you click on any paper, entity, or result anywhere in the app, the Inspector slides open on the right side and shows everything about that item — full abstract, author list, publication details, citation count, key claims extracted by E.D.I.T.H., methodology summary, and links to Wikidata for entity disambiguation. It's the "detail view" for anything you're looking at.

### Document Viewer

The built-in PDF reader. You open papers directly inside E.D.I.T.H. without switching to Preview or another app. You can highlight text and send it to Winnie ("Explain this passage"), copy it to your notes, or use it as the basis for a Sniper audit. The viewer supports annotation, zoom, and page navigation.

### Command Palette

Opened with CMD+K. A fuzzy search across the entire app — type any word and it finds matching panels, actions, documents, and commands. Type "export" to get export options, "mendeley" to jump to Mendeley sync, "sharpen" to trigger model sharpening. It's the fastest way to navigate.

### Rhythm

Research productivity tracking. Rhythm shows your daily, weekly, and monthly activity: papers read, queries made, notes written, analyses run, training data generated. It also tracks API costs — how much you're spending on Anthropic, OpenAI, MathPix, and other paid services — so you can budget your research expenses. It includes a "theory map" that shows how your research interests have evolved over time.

### DevOps

Training pipeline management. DevOps shows the status of your fine-tuning jobs, lets you trigger new training runs, view loss curves, and compare model versions. When the overnight sharpening produces new training data, DevOps is where you see the results and decide whether to submit a new fine-tune job. It also shows the full training manifest — every JSONL file, how many examples it contains, and when it was last updated.

### Cockpit

A technical system overview dashboard showing real-time metrics: CPU usage, memory pressure, GPU utilization (for MLX inference), Bolt drive I/O throughput, WebSocket connection count, event bus message rate, and connector health. This is the "mission control" view for when you want to make sure everything is performing at peak.

### Home

The landing dashboard. It shows a summary of recent activity, current research missions, system health at a glance, and quick-action buttons for common tasks (new chat, index a document, run sharpening). It's the first thing you see when you open E.D.I.T.H.

### The Soul Gauge

The Soul Gauge is a pulsing icon in the navigation rail that indicates the health and I/O speed of the Oyen Bolt drive. Under normal conditions, it pulses gently in Cobalt Blue, confirming the Thunderbolt 4 handshake is strong and the drive is responding at full speed. If the Bolt's temperature rises or the connection weakens — for instance, if you're running heavy ChromaDB queries during a hot day — the Soul Gauge shifts from Cobalt Blue to Amber, warning you to check your connection or give the drive a moment to cool. If the Bolt disconnects entirely, the Soul Gauge goes red and triggers the Ghost Protocol lockout. It is the single most important indicator in the UI — it tells you at a glance that your Soul is connected, healthy, and performing.

### The Resilience Overlay

Triggered by CMD+Shift+R, the Resilience Overlay is a floating heads-up widget — similar to an FPS counter in a video game — that displays real-time system health in a compact, always-on-top bar. It shows cache hit rates (how often ChromaDB serves results from memory versus disk), circuit breaker statuses for each API connector (green for healthy, amber for degraded, red for tripped), current session API costs in dollars and cents, and Bolt drive I/O latency in milliseconds. When a circuit breaker trips — say Anthropic returns rate-limit errors — the overlay shows it immediately so you can switch to Gemini or wait for the breaker to reset. Think of it as the dashboard of the Ferrari: you do not need it for driving, but when you want to know if an engine component is running hot, it tells you instantly.

---

## The Background Systems

Beyond the panels, E.D.I.T.H. runs several systems that operate continuously without you needing to interact with them:

**The Event Bus** is a real-time WebSocket pub/sub system that keeps every panel synchronized. When new search results arrive in Discover, the Library gets notified. When ChromaDB finishes indexing a document, the Chat panel knows about it. Everything stays in sync without polling.

**The Dream Engine** runs in the background and generates unsolicited insights. While you're working on one paper, the Dream Engine might notice a connection to another paper in your library that you haven't looked at in months and surface it as a "dream" notification.

**The Subconscious Linker** continuously scans for unexpected connections between papers in your library. If two papers in completely different subfields happen to use the same dataset or make complementary claims, the Linker flags it.

**The Speculative Indexer** watches your query patterns and pre-fetches papers from OpenAlex that you're likely to need. If you've been searching for "welfare stigma" papers, it starts pulling related papers on "administrative burden" and "take-up rates" and indexes them before you ask.

**The Mount Watcher** monitors the Bolt drive connection at 100 times per second. If the drive is pulled, it triggers the Ghost Protocol — purging all keys from memory, killing all API connections, shutting down the backend, and locking the screen. Your data is only ever on that physical drive in your hand.

---

## The Connectors

E.D.I.T.H. connects to fourteen external services, each serving a specific research purpose:

**Anthropic (Claude)** provides second-opinion AI analysis. When Winnie generates an answer, Claude can review it for accuracy. This is especially useful for methodology review, where two independent AI assessments reduce the chance of error.

**New York Times** provides real-time policy news. Since welfare policy is your domain, you can search NYT's archive for coverage of SNAP, TANF, Medicaid, and other programs. The top stories and most popular endpoints keep you current on policy developments relevant to your research.

**Mendeley** syncs your existing bibliographic library. If you've been managing references in Mendeley, E.D.I.T.H. can pull your entire collection — with all your annotations, highlights, and tags — and index it into ChromaDB.

**MathPix** converts equations and tables from PDF images into structured LaTeX. If a paper has a complex likelihood function and you need to reproduce it, MathPix extracts it cleanly.

**Notion** lets you export research, notes, and summaries to your Notion workspace for sharing with collaborators or advisors.

**OpenAlex** is the backbone of academic search. 250 million works, updated daily, with citation counts, author affiliations, and abstracts. It's the largest open academic database in the world.

**Stata** executes statistical analyses directly from E.D.I.T.H. You can write a .do file in the chat, and E.D.I.T.H. sends it to your local Stata installation for execution, returning the results inline. The Scratch directory on the Bolt serves as Stata's temp directory, taking advantage of Thunderbolt 4 speeds for I/O-heavy MLE estimations.

**R** provides an alternative statistical environment for methods not available in Stata.

**Google Earth Engine** gives access to satellite imagery and geospatial datasets. If you're studying the geographic distribution of welfare offices or the impact of environmental policy on land use, GEE provides the data.

**Semantic Scholar** and **CrossRef** provide citation data — who cited whom, what came before and after, and the full bibliographic metadata for any paper with a DOI.

**Connected Papers** generates visual citation maps — beautiful network graphs showing how a paper relates to the broader literature.

**DAGitty** is the engine behind the Causal Lab — it provides the formal DAG analysis algorithms that check whether your causal identification strategy is valid.

**LegiScan** tracks U.S. legislation. If you're studying welfare policy, you can search for specific bills, track their progress through committee, and access the full text of legislation.

---

## Security and Privacy

E.D.I.T.H. is built on the principle that your research data should never be anywhere you don't physically control. Here's how that works:

**Physical sovereignty.** All personal data — your papers, your vectors, your training logs, your Stata data — lives exclusively on the Bolt drive. When you unplug it, there is nothing on the Mac. No cloud backup, no sync service, no server anywhere.

**Ghost Protocol.** The Mount Watcher daemon monitors the Bolt connection at 100Hz. If you're in a café and someone gets too close, you pull the drive. Within 10 milliseconds, E.D.I.T.H. purges all decrypted keys from RAM, kills every API connection, shuts down the backend, and locks your screen. Your research exists only in your hand.

**Biometric Vault.** Instead of storing API keys in a plaintext .env file, E.D.I.T.H. can store them in the macOS Keychain, protected by the Secure Enclave. To access the keys, the app needs three things: the Bolt drive must be connected (something you have), Touch ID must authenticate (something you are), and the Keychain must contain the key (something the Mac knows). Three-factor authentication for every API call.

**Sovereign Audit (Zero-Knowledge Proofs).** When you run a Stata MLE estimation on sensitive data — census records, welfare enrollment data, Texas demographic files — you often need to share results with your advisor or committee without sharing the underlying data. The Sovereign Audit capability generates a Zero-Knowledge Proof hash of your statistical results. This is a mathematical certificate that proves your coefficients are statistically significant and your standard errors are correctly computed, without requiring anyone to see the raw dataset. You send the proof; your committee verifies the math is correct; the sensitive census data never leaves your Bolt drive. This is stored in a Sovereign_Proofs folder on the Bolt, creating an auditable trail of every result you have validated.

**Session management.** JWT tokens are issued per session and revoked automatically when you close the window. If the Bolt is disconnected, the session lock file is invalidated immediately.

**No hardcoded secrets.** The full architecture trial verifies that no API keys appear anywhere in the source code. The .gitignore protects .env, the chroma store, training data, and all cache files from ever being committed.

---

## The Training Pipeline

E.D.I.T.H. doesn't just use AI — she trains it. Here's how:

**Training data generation.** Every time you interact with Winnie — asking questions, correcting answers, highlighting passages, writing notes — that interaction becomes potential training data. The pipeline scripts convert these interactions into JSONL format, where each example is a system prompt, a user message, and an ideal assistant response.

**Domain-specific datasets.** Beyond interaction data, E.D.I.T.H. has generated specialized training sets from your academic work: dissertation essays, comparative politics examples, PEI data analysis, RAG retrieval pairs, and ontology concepts in political science. These make Winnie a specialist, not a generalist.

**The sharpening loop.** The overnight_sharpen.py script runs nightly. It takes the day's interactions, generates new training examples, validates them against quality standards, and appends them to the master training set. Periodically, the accumulated data is used to launch a new fine-tuning job on OpenAI, producing the next version of Winnie.

**The dual-brain architecture.** Both Winnie (fine-tuned OpenAI) and Gemini (Google's foundation model) answer every query. A judge function compares their answers. When they agree, confidence is high. When they disagree, the disagreement is logged as training data, and a human review determines which answer was better — feeding the next sharpening cycle.

**All training data lives on the Bolt.** The Brain directory stores every JSONL file, every fine-tune job config, and the feedback database. This means your trained Winnie is portable — the Bolt carries not just your data but your AI's accumulated intelligence.

---

## Keyboard Shortcuts

E.D.I.T.H. is designed for keyboard-driven research:

- **CMD+K** — Command Palette (fuzzy search everything)
- **CMD+N** — New chat
- **CMD+,** — Open Settings
- **CMD+1 through 9** — Switch panels (Chat, Library, Atlas, Map, Discover, Notes, Datasets, Runs, Doctor)
- **CMD+Shift+R** — Resilience Overlay (real-time cache/circuit/cost HUD)
- **CMD+E** — Save session state (StateWeld)
- **CMD+Shift+I** — Re-index all documents
- **CMD+?** — Show all shortcuts

---

## What Makes E.D.I.T.H. Different

Most AI research tools are cloud services. They store your data on someone else's server, require an internet connection to function, and could disappear if the company shuts down. E.D.I.T.H. is the opposite. She runs entirely on your hardware. She stores data only where you physically control it. She works offline (except for API calls to external connectors). She gets smarter over time through a training loop that you own. And she can be physically secured by unplugging a drive.

She is not a chatbot with a search engine attached. She is a complete research environment — literature discovery, methodology auditing, causal analysis, document management, note-taking, writing assistance, data analysis, and continuous AI improvement — unified in a single application that treats your privacy as sacred.
