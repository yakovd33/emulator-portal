# Visual Guide: Button Placement & UI

## Toolbar Layout

```
┌─────────────────────────────────────────────────────────────────┐
│                   8051 Studio - Top Toolbar                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  [CPU Icon] 8051 Studio  [Step] [Run] [Reset]                  │
│                                                                   │
│                      [Gauge] [Speed Slider] [—]                  │
│                                                                   │
│                    [Open] [Save] [—] [ISA Guide]                 │
│                     ◄——NEW——►                                    │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

The preset selector is in the error console header at the bottom of the
editor, alongside the diagnostics.

## Button Styling

### Open Button (📂)
```
┌──────────────────────┐
│  📂  Open  (F10)     │  ← Hover: lighter background
└──────────────────────┘
  
  ID: btn-open-file
  Icon: folder-open (Lucide)
  Label: "Open" (hidden on mobile)
  Tooltip: "Open File from Computer"
```

### Save Button (💾)
```
┌──────────────────────┐
│  💾  Save            │  ← Hover: lighter background
└──────────────────────┘
  
  ID: btn-save-file
  Icon: save (Lucide)
  Label: "Save" (hidden on mobile)
  Tooltip: "Save File to Computer"
```

## Responsive Design

### Large Screen (lg+)
```
Toolbar shows:
[Open] [Save] buttons with text labels
Full ISA Guide button
```

### Medium Screen (sm-lg)
```
Toolbar shows:
[Open] [Save] buttons with text labels
Abbreviated ISA Guide
```

### Small Screen (sm)
```
Toolbar shows:
[📂] [💾] buttons icon-only
Text labels hidden to save space
```

### Extra Small (xs)
```
Toolbar shows:
[📂] [💾] buttons icon-only
Very compact layout
```

## Color Scheme

### Open & Save Buttons
```
State:          Color:              Details:
Normal          slate-700           Dark gray background
Hover           slate-600           Lighter on hover
Active/Press    scale-95            Slight scale animation
Text            slate-200           Light text
Border          slate-600           Subtle border
```

### Comparison with Other Buttons

```
Type            Background          Border              Text
Step (blue)     sky-600             none                white
Run (green)     emerald-600         none                white
Reset (gray)    slate-800           slate-700           slate-300
ISA Guide       indigo-600/20       indigo-500/40       indigo-300
Open/Save       slate-700           slate-600           slate-200  ◄— NEW
```

## Click Flow Diagram

### Opening a File

```
User clicks [Open] button
           ↓
       openFile()
           ↓
    Click hidden file input
           ↓
  File browser dialog opens
           ↓
   User selects file
           ↓
  FileReader reads content
           ↓
 Content loaded to textarea
           ↓
   onCodeChanged() called
           ↓
  Assembly & Linting run
           ↓
  renderAll() updates display
           ↓
 Toast shows filename
```

### Saving a File

```
User clicks [Save] button
           ↓
       saveFile()
           ↓
 Write to the tab's file
           ↓
Browser may request permission
```

For a new file or **Save As**, a supported browser prompts for a destination.
Browsers without file-system access download a copy instead.

### Keyboard Shortcut

```
User presses Ctrl+O (or Cmd+O)
           ↓
  Global keydown listener
           ↓
   Calls openFile()
           ↓
        [same as above]

User presses Ctrl+S (or Cmd+S)
           ↓
  Global keydown listener
           ↓
   Calls saveFile()
           ↓
        [same as above]
```

## Element Hierarchy

```
<header>  (Toolbar)
├── Brand Section
│   ├── CPU Logo
│   ├── 8051 Studio Title
│   └── MCS-51 Badge
├── Execution Controls
│   ├── [Step] Button
│   ├── [Run] Button
│   ├── [Reset] Button
│   └── Speed Slider
├── File and Reference Controls
│   ├── [Open] Button
│   ├── [Save] Button
│   ├── Divider
│   └── [ISA Guide] Button
<main>
└── Error Console Header
    └── Preset Selector
Hidden Elements
    ├── <input type="file"> #file-input-open
    └── <a> #file-download-link
```

## Hidden Elements

### File Input Element
```html
<input id="file-input-open" 
       type="file" 
       accept=".asm,.s,.txt" 
       style="display: none;">
```
- Hidden from view
- Accepts: .asm, .s, .txt files
- Triggers file dialog when clicked

### Download Link Element
```html
<a id="file-download-link" 
   style="display: none;"></a>
```
- Hidden from view
- Used for downloading files
- JavaScript sets href and download attributes

## Accessibility

### Keyboard Support
```
Tab Order: ... → [Open] → [Save] → [ISA Guide] → ...

Shortcuts:
  Ctrl+O / Cmd+O  →  Open File
  Ctrl+S / Cmd+S  →  Save File
```

### Touch Support
```
Buttons are:
- 36px minimum height
- 44px+ recommended
- Touch-friendly size
- Clear hover feedback
```

### Screen Reader Support
```
Buttons have:
- type="button"
- title attribute with description
- Lucide icons (SVG)
- Clear text labels
```

## Animation & Transitions

### Hover Animation
```
Duration:  150ms
Easing:    ease
Properties: background-color, border-color
Effect:    Smooth color transition
```

### Click Animation
```
Duration:  Instant
Scale:     95% (slight reduction)
Effect:    Provides tactile feedback
```

### Toast Notification
```
Animation: Fade in/out
Duration:  2200ms (2.2 seconds)
Style:     Dark background with text
Position:  Bottom center of screen
```

## Screenshot Locations

### Where to Find the Buttons in Browser

```
Top of page, right side of toolbar:
- Look for folder icon = Open button
- Look for save/disk icon = Save button
- Both appear just before the ISA Guide button
- Visible on all screen sizes
```

## Troubleshooting Visual Issues

### Buttons Not Showing
1. Check browser zoom is 100%
2. Clear CSS cache (hard refresh: Ctrl+Shift+R)
3. Check browser window is wide enough
4. Try different browser

### Icons Not Showing  
1. Ensure Lucide icons library loaded
2. Check browser console for errors
3. Try different browser
4. Verify HTML file is complete

### Wrong Colors
1. Check if dark mode is active
2. Verify CSS wasn't modified
3. Try different browser
4. Clear browser cache

## Responsive Breakpoints

```
Screen Size         Layout
─────────────────────────────
< 640px (xs)        Icon-only buttons, vertical stack
640-768px (sm)      Icon with text labels
768-1024px (md)     Full toolbar, all labels visible
1024-1280px (lg)    Optimal layout
1280px+ (xl)        Maximum content visible
```

---

**Last Updated:** 2024
**Version:** 1.0
