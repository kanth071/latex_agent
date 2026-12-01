# ResearchWrite AI

**Professional AI-Powered LaTeX Academic Writing Assistant for Visual Studio Code**

ResearchWrite AI is a production-quality VS Code extension designed specifically for academic researchers, PhD scholars, and scientific authors writing papers in LaTeX. It enhances clarity, academic tone, and sentence flow directly in `.tex` documents while **strictly protecting** mathematical equations, citations, cross-references, and document structure.

---

## 🌟 Key Features

### 1. LaTeX Humanisation & Writing Engine
- **Humanise Academic Writing**: Eliminates robotic or repetitive academic phrasing, smooths transitions, and elevates academic prose to publication quality while preserving technical accuracy.
- **Academic Tone Improvement**: Tailors writing to five distinct academic styles (*formal*, *concise*, *technical*, *natural*, and *journal*).
- **Improve Clarity & Flow**: Untangles convoluted sentences and ensures coherent logical transitions between concepts.
- **Make Concise**: Trims academic fluff, filler, and verbose hedging without losing technical nuances or data.
- **Academic Expansion**: Elaborates on dense or terse passages, with all suggested additions clearly demarcated (`[SUGGESTED: ...]`).
- **Section-Specific Polish**: Context-aware editing calibrated specifically for *Abstracts*, *Introductions*, *Literature Reviews*, *Methodology*, *Results*, *Discussion*, and *Conclusions*.
- **Writing Quality Analysis**: Diagnostic breakdown of sentence quality, academic tone, readability, conciseness, and paragraph flow without touching the text.

### 2. Strict LaTeX Protection Engine
ResearchWrite AI uses a dedicated tokenizer and structural parser rather than naive regex replacement:
- **Math Protection**: Preserves inline math (`$...$`, `\(...\)`), display math (`$$...$$`, `\[...\]`), and equation environments (`equation`, `align`, `gather`, `multline`, etc.).
- **Reference & Citation Safety**: Protects all citation macros (`\cite`, `\citep`, `\citet`, etc.), labels (`\label`), and cross-references (`\ref`, `\eqref`, `\autoref`, `\cref`).
- **Environment & Macro Isolation**: Automatically safeguards figures, tables, algorithms, code listings, macros, and comments.
- **Deterministic Token Verification**: Validates token count, presence, and sequence before and after rewriting. If any token is missing or malformed, the extension safely fails and preserves the original document untouched.

### 3. Provider-Independent Architecture (Groq First)
- **Primary: Groq API**: Blazing-fast inference using high-performance models including `llama-3.3-70b-versatile`, `llama-3.1-70b-versatile`, `llama-3.1-8b-instant`, and `mixtral-8x7b-32768`.
- **Secondary: Google Gemini**: Direct integration with `gemini-2.0-flash` and `gemini-1.5-pro`.
- **Local: Ollama**: 100% private, offline inference running on your local machine (`llama3.3`, `mistral`, etc.).
- **Enterprise-Grade Secret Storage**: API keys are securely encrypted via VS Code's native `SecretStorage`—never logged, stored in settings files, or exposed to webviews.

### 4. Transparent Comparison & User Control
- **Side-by-Side Diff Preview**: Uses VS Code's native diff viewer to display the exact original versus proposed revision.
- **One-Click Actions**: Accept, Reject, or Copy the revised text.
- **Zero Silent Overwrites**: You remain in complete control of every single edit applied to your manuscript.

---

## 🚀 Getting Started

### 1. Installation
Install the extension in VS Code.

### 2. Configure Your Groq API Key
1. Get a free API key from [Groq Console](https://console.groq.com/keys).
2. Open the Command Palette (`Ctrl+Shift+P` or `Cmd+Shift+P` on macOS).
3. Run: **`ResearchWrite AI: Configure AI Provider API Key`**.
4. Select **Groq** and paste your API key. (Stored securely in VS Code's encrypted keychain).

### 3. Test Connection
Run: **`ResearchWrite AI: Test AI Provider Connection`** to verify your setup.

---

## ✍️ How to Use

1. Open any `.tex` or `.latex` research paper in VS Code.
2. Select any paragraph or passage you wish to improve.
3. Choose one of three convenient workflows:
   - **Right-Click Context Menu**: Right-click and choose **ResearchWrite AI** -> **Humanise Academic Writing** (or Tone, Clarity, Conciseness, etc.).
   - **Activity Bar Sidebar**: Click the **ResearchWrite AI** icon in the Activity Bar and click any writing operation button.
   - **Command Palette**: Press `Ctrl+Shift+P` and type `ResearchWrite AI`.
4. Review the revision in the side-by-side diff preview.
5. Click **Accept Revision** to apply it to your paper, or **Reject** to leave your text unchanged.

---

## ⚙️ Configuration Settings

Configure these options in VS Code Settings (`Ctrl+,` -> search for `ResearchWrite`):

| Setting | Default | Description |
|---|---|---|
| `researchwrite.provider` | `groq` | Primary AI provider (`groq`, `gemini`, `ollama`). |
| `researchwrite.groqModel` | `llama-3.3-70b-versatile` | Groq model for rewriting. |
| `researchwrite.academicStyle` | `formal` | Target style (`formal`, `concise`, `technical`, `natural`, `journal`). |
| `researchwrite.editingStrength` | `moderate` | Degree of restructuring (`subtle`, `moderate`, `substantial`). |
| `researchwrite.showDiffPreview` | `true` | Show side-by-side diff preview before applying edits. |
| `researchwrite.preserveEquations` | `true` | Strictly isolate and protect math expressions. |
| `researchwrite.preserveCitations` | `true` | Strictly protect citations and bibliography references. |
| `researchwrite.temperature` | `0.2` | Sampling temperature (lower = more deterministic & factual). |
| `researchwrite.ollamaBaseUrl` | `http://localhost:11434` | Endpoint for local Ollama instances. |

---

## 🛡️ LaTeX Safety & Privacy Guarantees

- **No Silent Modification**: The extension never alters your file without explicit user confirmation.
- **Zero Fabrication**: Prompts strictly forbid the LLM from inventing citations, experimental results, numerical figures, or altering scientific conclusions.
- **Privacy First**: Only the selected passage (and minimal immediate surrounding context) is sent to the provider. The entire manuscript is never uploaded unnecessarily.

---

## 🧪 Testing

Run the automated test suite covering tokenizer, protection, restoration, validation, agents, and providers:

```bash
npm run build:tests
npm test
```

43/43 automated tests verify LaTeX protection, equation isolation, citation preservation, and structural validation.

---

## 📄 License
MIT License. Built for researchers and scientific authors worldwide.
# latex_agent
# latex_agent
