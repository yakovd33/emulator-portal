# SiliconBench

## Running the project

Use Node.js 20.9 or newer. Install the locked dependencies with `npm ci`,
then run `npm run dev` and open `http://localhost:3000`. For a production
build, run `npm run build` followed by `npm start`. Run `npm test` for
the simulator regression suite.

The Next.js App Router serves the portal at `/` and the converter at
`/converter`. The original `/index.html` and
`/decimal_to_binary_converter.html` URLs also work. Append `?from=binary`
to either converter URL to open binary-to-decimal mode.
Four additional converters are available at `/converter/binary-to-hexadecimal`,
`/converter/hexadecimal-to-binary`, `/converter/hexadecimal-to-decimal`, and
`/converter/decimal-to-hexadecimal`. They support signed values, fractional
and repeating digits, direction swapping, and exact integer arithmetic.
The tool directory also links to ten additional pages for octal, BCD,
Excess-3/Aiken and Gray codes, ASCII, URL encoding, RGB565, hex dumps,
storage units, and transfer rates. Calculations run locally in the browser.
The engineering blog at `/blog` contains ten practical guides to
microcontrollers, assembly, processor architecture, number systems, and logic.
Additional tools cover arbitrary integer bases, signed representations,
parity, RGB888, capacitor markings, resistor and capacitor networks,
RC filters, and single-LED resistor sizing.
The directory also includes RL and LC calculations, 555 timers, op-amp
gain, ideal ADC/DAC calculations, sampling aliases, dBm conversion, and
battery runtime estimates. Each tool documents its assumptions.

The simulator is a standalone HTML page. Both the development and production
build commands copy it and its existing assets into `public/` so its original
URL and relative paths work. Edit its source files in the project root and
`assets/`. Run `node scripts/prepare-studio.mjs` to refresh the served
copy if you edit those files while the dev server is running.

Portal and converter components live in `app/` and `components/`. The
typed catalog and directory data and number conversion logic live in `lib/`.
The homepage is composed in `app/page.tsx`. Its catalog, filters, preview,
and shared state use React components in `components/portal/`. Run
`npm run typecheck` for strict TypeScript checks.

## Deploying to Vercel

Run `npm run deploy` for a preview deployment or `npm run deploy:prod` to
deploy to production. These scripts use the installed Vercel CLI. On another
machine, install it with `npm install -g vercel` and sign in with `vercel login`.
On a fresh checkout, run `npm ci` and then
`npm run vercel:link` to connect this directory to `eropa/emulator-portal`.
The link is stored locally in `.vercel/`. Vercel runs `npm run build`,
including the step that prepares the standalone simulator.

## Search and deployment

The portal, converter, and simulator include search and social-sharing descriptions.
Blog articles have individual titles, descriptions, canonical URLs, and structured
data. The generated `/sitemap.xml` includes the blog routes when
`NEXT_PUBLIC_SITE_URL` is set to the preferred production origin (for example,
`https://example.com`); Vercel's production project URL is used when available.
Use one preferred domain and redirect alternate domains to it.

## Web Analytics

The pages include Vercel Web Analytics using the HTML integration; no
npm package is required. Enable Web Analytics in the Vercel project dashboard
and redeploy to serve the analytics script and collect page views. The script
is provided by Vercel on deployed sites, not when opening the files locally.
See [Vercel's analytics documentation](https://vercel.com/docs/analytics) for
details about the data collected.

## Welcome! 👋

Your 8051 MCS-51 Assembly Simulator has been enhanced with **professional file management capabilities**.

## What's New

✨ **File Operations**
- 📂 Open files from your computer
- 💾 Save your code to download
- ⌨️ Keyboard shortcuts (Ctrl+O, Ctrl+S, Cmd+O, Cmd+S)
- 🔔 Toast notifications
- 📱 Responsive design

## 🚀 Getting Started (30 seconds)

1. **Open the simulator:**
   - Double-click `8051_studio_mcs_51_assembly_simulator.html`
   - Or right-click → Open with → Your favorite browser

2. **See the new buttons:**
   - Look at the toolbar (top of page)
   - You'll see "Open" and "Save" buttons

3. **Try it out:**
   - Click "Open" to load an assembly file
   - Click "Save" to download your code
   - Or use keyboard: Ctrl+O and Ctrl+S

### Editing RAM and SFR values

Click a RAM byte or SFR card to edit it in hexadecimal or decimal. Valid
values update immediately; the field is formatted when you leave it. Invalid
values are reported and the last valid value is restored.

Drag across RAM cells to select a rectangular area. Enter one hexadecimal
byte to fill the selection, or enter one byte per cell separated by spaces or
commas, in row order from top left to bottom right. Values can include an `H`
suffix (for example, `10H 20H 30H 40H`). Select four cells for those four
values. Apply writes the values; Cancel leaves RAM unchanged.

### Automatic command comments

Select assembly lines and use the floating **Comment** button (or Alt+C) to
add short explanations that name the operands. Instructions and directives
are supported; existing comments and unrecognized lines are left unchanged.

## 📚 Documentation

Choose based on what you need:

| File | Purpose | Read Time |
|------|---------|-----------|
| **QUICK_START.md** | Get going fast | 5 min |
| **FILE_OPERATIONS_GUIDE.md** | Learn all features | 10 min |
| **VISUAL_GUIDE.md** | Understand the UI | 8 min |
| **CHANGES_SUMMARY.md** | Technical details | 5 min |
| **SUMMARY.md** | Complete overview | 7 min |

### Quick Links to Common Tasks

**I want to...**
- 🎯 [Get started immediately](QUICK_START.md)
- 📖 [Learn how to use Open/Save](FILE_OPERATIONS_GUIDE.md#how-to-use)
- 🛠️ [Understand what changed](CHANGES_SUMMARY.md)
- 🎨 [See button layout](VISUAL_GUIDE.md)
- ❓ [Fix a problem](FILE_OPERATIONS_GUIDE.md#troubleshooting)

## 🎯 Main Features

### Open File (📂)
```
Click "Open" button
  ↓
Browse your computer
  ↓
Select .asm, .s, or .txt file
  ↓
Code loads and runs automatically
```

**Keyboard:** Ctrl+O (Windows/Linux) or Cmd+O (Mac)

### Save File (💾)
Click **Save** to save the active tab. In browsers supporting the File System
Access API, files opened or saved through the UI can be saved back to the same
location during the session, subject to browser permission. Use the arrow next
to Save and choose **Save As** to select a different file. Save is disabled
when the active tab is already saved; Save As remains available.

Browsers without this API download a copy instead; they cannot save back to the
original file or provide a Save As file picker.

**Keyboard:** Ctrl+S / Cmd+S to save; Ctrl+Shift+S / Cmd+Shift+S to save as.

Open tabs and their contents, including unsaved edits, are stored in the
browser's local storage and restored next time. Supported browsers also retain
file associations; they may ask for permission again when saving. Clearing
site data or using a different browser or profile removes access to this
session. The browser warns before leaving with unsaved edits. This local backup
does not replace saving files to your computer.

Assembly errors also appear beside their corresponding editor lines. The error
console opens automatically when a new error or warning appears and lists
details; it can still be collapsed or resized manually. Operand validation
checks supported instruction forms; invalid symbols, jump ranges, ROM address
overflow, and overlapping code addresses are also reported.
The assembler accepts decimal, `H`-suffixed hexadecimal, `B`-suffixed binary,
and `0x`-prefixed hexadecimal numbers. Non-comment lines after `END` are ignored
and reported as warnings.
Complemented bit operands (`/bit`) are supported only by `ANL C` and `ORL C`.
Numeric SFR bit addresses must map to a bit-addressable SFR in the simulator.

## ✅ What You Get

| Item | Included |
|------|----------|
| Enhanced HTML file | ✅ |
| File Open functionality | ✅ |
| File Save functionality | ✅ |
| Keyboard shortcuts | ✅ |
| Full documentation | ✅ |
| No dependencies | ✅ |
| Works offline | ✅ |
| Browser compatible | ✅ |

## 🌍 Browser Support

✅ Works in all modern browsers:
- Chrome/Chromium
- Firefox
- Safari
- Edge
- Brave
- Vivaldi
- Opera

## 📋 Files Included

```
Your Downloads folder contains:
├── 8051_studio_mcs_51_assembly_simulator.html ← THE MAIN FILE
├── README.md                                   ← You are here
├── QUICK_START.md                              ← Start here for how-to
├── FILE_OPERATIONS_GUIDE.md                    ← Detailed guide
├── CHANGES_SUMMARY.md                          ← What was changed
├── VISUAL_GUIDE.md                             ← UI design details
└── SUMMARY.md                                  ← Complete overview
```

## 🔒 Privacy & Security

✅ **100% Safe**
- No data sent to servers
- Files stay on your computer
- No tracking
- No external dependencies
- Works completely offline

## 💡 Pro Tips

1. **Power users:** Use Ctrl+O and Ctrl+S keyboard shortcuts
2. **Testing:** Keep test files handy to load quickly
3. **Backup:** Always save before making major changes
4. **Sharing:** Saved files can be shared with others to run
5. **Workflow:** Use with Keil, AS51, or other assemblers

## ❓ Frequently Asked Questions

**Q: Do I need internet?**
A: No, everything works offline.

**Q: What file formats work?**
A: .asm, .s, and .txt files.

**Q: Where do files save?**
A: Your browser's Downloads folder.

**Q: Can I use with other assemblers?**
A: Yes! Save your code and use with Keil, AS51, etc.

**Q: Does it save my work automatically?**
A: No, you must click Save or press Ctrl+S.

**Q: What if buttons don't appear?**
A: Clear cache (Ctrl+Shift+Delete) and reload.

## 🚀 Quick Reference

| Task | Button | Keyboard |
|------|--------|----------|
| Open file | Click Open (📂) | Ctrl+O / Cmd+O |
| Save file | Click Save (💾) | Ctrl+S / Cmd+S |
| Compile | Automatic when loading | - |
| Step execution | Click Step button | F10 |
| Step backward | Click the icon-only back-step button (up to 1000 instructions) | - |
| Run/Pause | Click Run button | F11 |
| Reset CPU | Click Reset button | - |

## 📞 Need Help?

1. **Quick question?** → Read [QUICK_START.md](QUICK_START.md)
2. **How do I use it?** → Read [FILE_OPERATIONS_GUIDE.md](FILE_OPERATIONS_GUIDE.md)
3. **What changed?** → Read [CHANGES_SUMMARY.md](CHANGES_SUMMARY.md)
4. **How does it look?** → Read [VISUAL_GUIDE.md](VISUAL_GUIDE.md)
5. **Full details?** → Read [SUMMARY.md](SUMMARY.md)

## 🎉 You're All Set!

Your simulator is ready to use. Just:

1. Open the HTML file in your browser
2. See the new Open/Save buttons
3. Start working with files!

**That's it!** No installation, no setup, just open and use.

---

## Version Information

| Item | Details |
|------|---------|
| Version | 1.0 with File Operations |
| File Size | 161 KB |
| Compatibility | All modern browsers |
| Dependencies | None |
| Installation | None required |
| Last Updated | 2024 |

---

## 🎓 Learning Path

New to the simulator?
1. Open the HTML file
2. Try loading an example with "Open"
3. Click "Step" to execute one instruction
4. Watch registers change in real-time
5. Use "ISA Guide" to learn instruction details
6. Save your work with "Save"

Experienced user?
1. Write your code
2. Use Ctrl+S to save often
3. Use Ctrl+O to load test files
4. Step through execution
5. Use ISA Guide for reference

---

## 🙌 Enjoy!

Your enhanced 8051 Simulator is ready. Happy coding! 🚀

**Questions or feedback?** Check the documentation files above.

---

**Made with ❤️ for MCS-51 Assembly programmers**

Last updated: 2024
