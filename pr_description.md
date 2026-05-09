🎯 **What:** Removed unused `Any` import from `typing` in `backend/agents/readability_agent.py`.
💡 **Why:** `Any` was imported but not referenced anywhere in the file. Removing unused imports improves maintainability by reducing visual noise and making dependencies cleaner.
✅ **Verification:** Verified locally that `Any` is not used in the file, and ran the full Python test suite (`python -m pytest tests/`) successfully.
✨ **Result:** Cleaned up import statement without affecting behavior.
