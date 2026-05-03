# Azure Translator (Static Website)

This folder contains a **HTML/CSS/JS-only** Translator demo:

- User enters **Translator key** and **Location/Region** in the dashboard (stored locally in `localStorage`)
- User selects **From** / **To** languages (source can be auto-detected)
- Translates via the Microsoft Translator Text API (`api-version=3.0`)

## Run locally

From the repo root:

```powershell
cd Translator/web
python -m http.server 8001
```

Open `http://localhost:8001`.

## Security note

Putting an Azure subscription key in browser code exposes it to anyone who can access the page.
For production, use a backend to mint short-lived auth tokens and call the API through that backend.

