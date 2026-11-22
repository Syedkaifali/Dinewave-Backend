# Blueprint: Premium Table-Specific QR Code System

Introduce an elite, premium-only **Dynamic Table-Specific QR Codes** feature inside the DineWaves Restaurant Portal. This will allow Pro & Premium restaurants to deploy separate QR codes on individual tables. When a customer scans a table's QR, the table number is prefilled and verified on their device, eliminating manual entry and ordering mix-ups.

---

## 1. Architectural Design

To maintain absolute structural integrity, efficiency, and backwards-compatibility, this system will operate without heavy state persistence:
- **Dynamic Derivation**: The system will dynamically derive table QR codes from the existing `table_count` configuration of the restaurant. If `table_count` is 15, we dynamically display and generate 15 separate table QR options on-the-fly.
- **Query Parameter Mapping**: Each QR links to the restaurant's menu URL appended with `?table=X` (where `X` is the table number).
- **SaaS Gating**: 
  - **Standard Plan**: Only the master, generic QR code is available. Table-specific generation is locked behind a premium card block.
  - **Pro & Premium Plans**: Full access to the Table-Specific QR Generator, individual downloads, live preview swapping, and the Batch Print Master layout.

---

## 2. Portal UI Specifications (`public/portal/index.html`)

We will place a beautiful, cohesive sub-section inside the main QR section (`#rssec-qr`):
```html
<!-- Table-Specific QR Manager Card -->
<div class="card" style="margin-top:20px; position:relative; overflow:hidden; border:1px solid var(--border); border-radius:20px; background:white; padding:24px;">
  <!-- Pro Lock Overlay for Standard Plan -->
  <div id="table-qr-pro-lock" class="hidden" style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(255,255,255,0.92); backdrop-filter:blur(4px); z-index:11; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding: 20px;">
    <div style="font-size:36px; margin-bottom:12px;">🔒</div>
    <h3 style="font-size:18px; font-weight:800; color:var(--navy); margin-bottom:6px;">Dynamic Table-Specific QRs</h3>
    <p style="font-size:13px; color:var(--mid); max-width:380px; margin-bottom:16px; line-height:1.5;">Track orders precisely. Generate distinct QR codes for each table so customers never have to type their table number again.</p>
    <button class="btn btn-primary btn-sm" onclick="rsSec('billing', document.getElementById('rnb-billing'))">Upgrade to Pro Now</button>
  </div>
  
  <!-- Section Content -->
</div>
```

### Table List Elements:
- A responsive, clean list/grid of tables currently configured.
- Each table item will show:
  - **Table Label**: e.g., "Table 5"
  - **Interactive Swapper**: "Swaps" the active canvas on the primary visual standee (left preview) to load the QR code for `?table=5` and appends a elegant **"TABLE 5"** indicator label. This gives the owner a real-time high-fidelity proof of the design before downloading!
  - **Tactile Quick Action buttons**:
    - **Copy URL**: Copies the exact URL with `?table=X`.
    - **Download PNG**: Triggers canvas rendering and download of that table's exact frame standee.
    - **"Print All Table QR Codes" Master Action**: Opens a print-optimized preview overlay containing a beautifully aligned grid of all table standees (formatted precisely for multi-column paper grids) and opens the standard system print dialog.

---

## 3. Controller Actions (`public/portal/app-v2.js`)

We will integrate cohesive, modular controller actions:
1. `initTableQRCodes()`: Reads restaurant details (`table_count` and slug), evaluates subscription tier, shows/hides the premium lock overlay, and builds the tables list dynamically in the DOM.
2. `previewTableQR(tableNum)`: Swap-updates the main QR preview. Regenerates the primary preview QR code with `?table=tableNum` and sets a visible text indicator on the standee mockup so the user sees the prefilled table number.
3. `downloadTableQR(tableNum)`: Triggers high-res canvas generation of the selected table QR frame with embedded logo and downloads it directly to local disk as `dinewaves_table_X_qr.png`.
4. `openBatchPrintModal()`: Aggregates all tables into a beautiful grid mockup inside a full-screen print overlay with high-resolution standee designs. It calls `window.print()` safely with custom `@media print` CSS overrides that isolate the printable cards and hide all navigation sidebars.

---

## 4. Customer Checkout Experience (`routes/menu.js`)

We will enrich the client-side table rendering script inside `routes/menu.js`:
- Check for `?table=X` search parameters on page load.
- If present and valid (i.e. `X` is between 1 and `table_count`):
  - Automatically pre-select Table `X` in the checkout dropdown.
  - Set the `<select>` element to `disabled="true"` to prevent user error.
  - Inject an elegant green checked badge: `🔒 Table prefilled & verified via table QR` to give the guest complete peace of mind that their order is routed to their exact location.
  - Ensure standard JS form submission still picks up the correct disabled value directly from the select node.

---

## 5. Verification Checklist

1. **Plan Check**: Verify Standard plan exhibits the lock overlay, and Pro/Premium plans render the table lists properly.
2. **Dynamic Generation**: Verify that modifying the table count in settings updates the table QR list instantly.
3. **Live Preview**: Swapping a table inside the manager updates both the Left Standee QR code and visual table number indicator correctly.
4. **Client Checkout**: Verify that visiting `/menu/rest_slug?table=3` locks in Table 3, disables modification, and exhibits the secure green lock badge during checkout.
5. **No Regression**: General QR code usage with manual table entry continues to work perfectly when `?table` is omitted.
