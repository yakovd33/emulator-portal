# Quick Start: 8051 Simulator File Operations

## 🚀 What's New

Your 8051 Assembly Simulator now has full file management capabilities!

## ✨ Features Added

### File Operations
- **Open File** - Load `.asm`, `.s`, or `.txt` files from your computer
- **Save File** - Save the active tab; use the arrow next to Save for Save As

### Keyboard Shortcuts (NEW!)
- **Ctrl+O** (or **Cmd+O** on Mac) → Open File
- **Ctrl+S** (or **Cmd+S** on Mac) → Save File
- **Ctrl+Shift+S** (or **Cmd+Shift+S** on Mac) → Save As

## 🎯 How to Get Started

### Method 1: Using Buttons (Easiest)
1. Open the HTML file in your browser
2. Click the **Open** button (📂 folder icon) in the toolbar
3. Select a file from your computer
4. Code loads automatically and runs!

### Method 2: Using Keyboard Shortcuts (Fastest)
1. Open the HTML file in your browser
2. Press `Ctrl+O` (Windows/Linux) or `Cmd+O` (Mac)
3. Select a file and you're done!

### Saving Your Work
1. Click the **Save** button (💾 save icon) in the toolbar
   - OR press `Ctrl+S` (Windows/Linux) or `Cmd+S` (Mac)
2. Select a location if prompted. Later saves use the same file when your
   browser supports the File System Access API.
3. Use the arrow next to Save for **Save As**. Unsupported browsers download a
   copy instead and cannot overwrite the original file directly.

## 📊 What Was Modified

```
8051_studio_mcs_51_assembly_simulator.html
├── UI Changes
│   ├── Added "Open" button to toolbar
│   ├── Added "Save" button to toolbar
│   ├── Added hidden file input element
│   └── Added hidden download link element
├── JavaScript Functions
│   ├── openFile() - Opens a file picker
│   ├── saveFile() - Saves to a selected file or downloads a copy
│   ├── File input handler - Loads and processes files
│   └── Keyboard shortcuts - Global Ctrl+O/S and Cmd+O/S
└── Styling
    └── Buttons styled to match existing UI
```

## ✅ Verification Checklist

After opening the file in your browser, you should see:
- [ ] New "Open" button in the top toolbar (folder icon)
- [ ] New "Save" button next to Open button (save icon)
- [ ] Both buttons have hover effects (lighter shade on hover)
- [ ] Can click Open to select files
- [ ] Can press Ctrl+O (or Cmd+O) to open files
- [ ] Can click Save to download code
- [ ] Can press Ctrl+S (or Cmd+S) to save code
- [ ] Toast notifications appear for file operations
- [ ] Code is automatically assembled after loading

## 🌍 Browser Support

✅ Works in all modern browsers:
- Chrome/Chromium 13+
- Firefox 10+
- Safari 10.1+
- Edge 12+
- Brave, Vivaldi, and other Chromium browsers

## 🔒 Privacy & Security

✅ **100% Local Processing**
- No data sent to any server
- Files never leave your computer
- All operations happen in your browser
- No tracking or analytics

## 📝 File Format Support

**Input Files:**
- `.asm` - Assembly source files
- `.s` - Assembler source files
- `.txt` - Plain text files

**Output Files:**
- Saves as `program.asm` by default
- Can be opened with any text editor
- Ready to use with any MCS-51 assembler

## 🛠️ Advanced Usage

### Using with External Assemblers

1. **Save your program:**
   - Click Save or press Ctrl+S
   - File is `program.asm`

2. **Use with Keil uVision:**
   - Create new project
   - Add `program.asm` as source
   - Compile as usual

3. **Use with AS51 or similar:**
   - Load `program.asm` as input
   - Assemble to generate object file
   - Link and run on your 8051

### Workflow Example

```
1. Load example from simulator
2. Click Open, select your_code.asm
3. Code loads and runs
4. Test and debug in simulator
5. Make changes in editor
6. Click Save to save your work
7. Use saved file with other tools
```

## 📚 Documentation Files Included

- `FILE_OPERATIONS_GUIDE.md` - Detailed user guide
- `CHANGES_SUMMARY.md` - Technical implementation details
- `QUICK_START.md` - This file

## 🐛 Troubleshooting

**Q: Buttons don't appear**
→ Clear browser cache and reload (Ctrl+Shift+Delete or Cmd+Shift+Delete)

**Q: Keyboard shortcuts don't work**
→ Use the buttons instead - some browsers intercept these keys

**Q: File won't load**
→ Ensure file is text format (.asm, .s, or .txt)
→ Try opening with text editor first to verify content

**Q: Save downloads to wrong location**
→ Check browser download settings
→ Rename file in Downloads folder if needed

## 💡 Tips & Tricks

1. **Fast Workflow:** Use Ctrl+O and Ctrl+S for quick file access
2. **Multiple Files:** Open files one at a time (each replaces previous)
3. **Backup:** Always save before making major changes
4. **Sharing:** Saved files can be shared with others to run in simulator
5. **Testing:** Load different test files and compare results

## 🎓 Learning Resources

The simulator includes:
- 5 built-in example programs
- Interactive CPU simulation
- Real-time register watching
- Instruction-by-instruction stepping
- Full MCS-51 ISA documentation

## 📞 Support

For issues or questions:
1. Check the FILE_OPERATIONS_GUIDE.md
2. Verify file format is correct
3. Try a different browser
4. Clear cache and cookies

---

**Version:** 1.0 with File Operations
**Released:** 2024

Enjoy your enhanced 8051 Simulator! 🎉
