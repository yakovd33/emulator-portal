# 8051 Simulator - File Operations Guide

## What Was Added

The 8051 Assembly Simulator supports multiple editor tabs, opening files from your computer, and saving the active file.

### New Features

#### 1. **Open File Button** 📂
- Located in the toolbar next to the Reset button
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

#### 2. **Save File Button** 💾
- Located in the toolbar next to the Open button
- Downloads the active tab using its file name
- Saves all code from the editor to your computer
- Shows toast notification confirming save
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
2. Your browser downloads the active tab using its current file name
3. Choose a location to save on your computer
4. The file is ready to use with other assemblers or tools

**Method 2: Using Keyboard Shortcut**
1. Press `Ctrl+S` (Windows/Linux) or `Cmd+S` (Mac)
2. Your file is automatically downloaded
3. Done!

### Technical Details

#### Added UI Elements:
- **Open Button**: `id="btn-open-file"` - Styled button with folder icon
- **Save Button**: `id="btn-save-file"` - Styled button with save icon
- **Hidden File Input**: `id="file-input-open"` - Accepts `.asm`, `.s`, `.txt` files
- **Download Link**: `id="file-download-link"` - Used for file download

#### JavaScript Functions:

```javascript
function openFile()
```
- Triggers the file input dialog

```javascript
function saveFile()
```
- Creates a Blob from editor content
- Triggers browser download
- Shows confirmation toast

#### File Input Handler:
- Reads each selected file as text and creates one editor tab per file
- Switching tabs restores that tab's code and reassembles it
- Saving downloads the active tab under its own name
- Resets file input so the same files can be selected again

#### Keyboard Shortcuts:
- `Ctrl+O` or `Cmd+O` - Open File
- `Ctrl+S` or `Cmd+S` - Save File
- Works globally across the page (even when not focused on editor)

### Browser Compatibility

✅ **Supported Browsers:**
- Chrome/Chromium 13+
- Firefox 10+
- Safari 10.1+
- Edge 12+
- Opera 15+
- Brave, Vivaldi, and other Chromium-based browsers

### Notes

- Files are processed entirely in your browser - no data sent to servers
- Large files (>1MB) may take a moment to load
- File content is automatically assembled and linted
- Save downloads to your browser's default download folder
- You can rename the downloaded file as needed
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
