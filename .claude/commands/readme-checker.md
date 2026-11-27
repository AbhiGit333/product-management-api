---
name: readme-checker
description: Check README.md against src/routes/products.js and package.json for accuracy
---

Compare README.md against src/routes/products.js and package.json.
Report any endpoint, script, or dependency mentioned in one but missing from the other.
Output a short bullet list of mismatches, or the single line "README is accurate" if none are found.