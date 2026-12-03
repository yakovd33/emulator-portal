# 8051 Simulator - File Operations Guide

## What Was Added

The 8051 Assembly Simulator supports multiple editor tabs, opening files from your computer, and saving the active file.

### New Features

#### 1. **Open File Button** 📂
- Located on the right side of the toolbar
- Click to open file dialog and select `.asm`, `.s`, or `.txt` files
- Automatically loads the selected file into the editor
- Supports selecting several files at once; each file opens in its own tab
- Triggers code assembly and linting automatically
- Shows toast notification with filename
- **Keyboard Shortcut:** `Ctrl+O` (Windows/Linux) or `Cmd+O` (Mac)

#### Editor Tabs
- Click **+** beside the tabs to create a blank tab
- Click a tab to switch files; each tab keeps its own code
- Click **×** to close a tab; unsaved edits prompt for confirmation
- An asterisk marks tabs with unsaved edits
- Open tabs, the active tab, and unsaved edits are restored from local browser
  storage when you return; save files separately as a backup

#### 2. **Save File Button** 💾
- Located in the toolbar next to the Open button
- Saves the active tab to its associated file during the session, with browser permission
- For a new file, opens a save picker in supported browsers
- Use the arrow beside Save and choose **Save As** to select a different file
- Save is disabled when the active tab is already saved; Save As is still available
- Browsers without the File System Access API download a copy instead
- **Keyboard Shortcut:** `Ctrl+S` (Windows/Linux) or `Cmd+S` (Mac)

### How to Use

#### Opening a File:

**Method 1: Using the Button**
1. Click the **Open** button in the toolbar (folder icon)
2. Select one or more `.asm`, `.s`, or `.txt` files from your computer
3. Each selected file opens in a separate tab; the last one becomes active
4. The active code is assembled automatically and errors or warnings are displayed

**Method 2: Using Keyboard Shortcut**
1. Press `Ctrl+O` (Windows/Linux) or `Cmd+O` (Mac)
2. Select a file from the dialog
3. Done!

#### Saving Your Work:

**Method 1: Using the Button**
1. Click the **Save** button in the toolbar (save icon)
2. Choose a location if prompted, and grant write permission if requested
3. Later saves write to the same file in supported browsers
4. Choose **Save As** from the adjacent arrow to save to another file

**Method 2: Using Keyboard Shortcut**
1. Press `Ctrl+S` (Windows/Linux) or `Cmd+S` (Mac)
2. The active file is saved, or a location is requested for a new file
3. Done!

Use `Ctrl+Shift+S` (Windows/Linux) or `Cmd+Shift+S` (Mac) for Save As.

### Technical Details

#### Added UI Elements:
- **Open Button**: `id="btn-open-file"` - Styled button with folder icon
- **Save Button**: `id="btn-save-file"` - Styled button with save icon
- **Save As Menu**: `id="btn-save-menu"` and `id="btn-save-as"`
- **Hidden File Input**: `id="file-input-open"` - Accepts `.asm`, `.s`, `.txt` files
- **Download Link**: `id="file-download-link"` - Used for file download

#### JavaScript Functions:

```javascript
function openFile()
```
- Uses a file picker with file handles when supported; otherwise uses the file input

```javascript
function saveFile()
```
- Writes to the tab's file handle, requesting permission when needed
- Save As selects a new handle; unsupported browsers download a copy instead

#### File Input Handler:
- Reads each selected file as text and creates one editor tab per file
- Switching tabs restores that tab's code and reassembles it
- Each tab's file handle is stored locally when supported; the browser may
  request permission again after reopening
- Resets file input so the same files can be selected again

#### Keyboard Shortcuts:
- `Ctrl+O` or `Cmd+O` - Open File
- `Ctrl+S` or `Cmd+S` - Save File
- `Ctrl+Shift+S` or `Cmd+Shift+S` - Save As
- Works globally across the page (even when not focused on editor)

### Browser Compatibility

Saving back to the same file requires File System Access API support and a
secure context. Chromium-based browsers generally support it; other browsers
fall back to file uploads and downloads. A download cannot be associated with
the original file or a chosen Save As location by the application.

### Notes

- Files are processed entirely in your browser - no data sent to servers
- Tabs and their contents are stored locally for this browser and site; clearing
  site data or switching browsers or profiles removes access to them
- Large files (>1MB) may take a moment to load
- File content is automatically assembled and linted
- With the download fallback, the browser controls the download location and filename
- Keyboard shortcuts work from anywhere on the page

### Keyboard Shortcuts Reference

| Action | Windows/Linux | Mac |
|--------|---------------|-----|
| Open File | `Ctrl + O` | `Cmd + O` |
| Save File | `Ctrl + S` | `Cmd + S` |

### Troubleshooting

**Q: The Open button doesn't appear**
- Make sure you have the latest version of the HTML file
- Clear your browser cache and reload
- Try a different browser

**Q: Can't load my file**
- Ensure the file has the correct extension (.asm, .s, or .txt)
- Check that the file isn't corrupted
- Try opening it with a text editor first

**Q: Save button doesn't work**
- Check your browser's download settings
- Ensure downloads are allowed for this site
- Try a different browser if the issue persists

**Q: Keyboard shortcuts don't work**
- Try using the button instead - some browsers may require different key combinations
- In some browsers, `Ctrl+S` or `Cmd+S` might be intercepted for browser functions
- Use the button as an alternative method

---

**Version:** Enhanced with File Operations & Keyboard Shortcuts
**Last Updated:** 2024
