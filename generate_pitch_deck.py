#!/usr/bin/env python3
"""
DineWaves SaaS Pitch Deck PDF Generator (HTML-to-Chrome compilation Engine)
Generates an award-winning, pixel-perfect, luxury pitch deck PDF at:
/Users/skaif/Desktop/DineWaves_SaaS_Pitch_Deck.pdf

Bypasses ReportLab limitations by compiling a bespoke glassmorphic HTML presentation
and printing it via headless Google Chrome to capture rich typography, shadows, gradients,
and professional design layers that match the premium website perfectly.
"""

import os
import subprocess
from datetime import datetime

HTML_FILE = "/Users/skaif/Desktop/dinn/pitch_deck.html"
PDF_FILE = "/Users/skaif/Desktop/DineWaves_SaaS_Pitch_Deck.pdf"

def build_pitch_deck_html():
    """Generates the absolute state-of-the-art HTML slide deck markup"""
    current_date = datetime.now().strftime("%B %Y")
    
    html_content = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>DineWaves SaaS Pitch Deck</title>
    <!-- Google Fonts - Matching actual website fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,600;0,700;0,900;1,400;1,600&family=DM+Sans:wght@300;400;500;700;800&display=swap" rel="stylesheet">
    <!-- Material Symbols -->
    <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" rel="stylesheet" />
    
    <style>
        /* ==========================================================================
           Print Configuration & Global Layout
           ========================================================================== */
        @page {{
            size: A4 landscape;
            margin: 0;
        }}
        * {{
            box-sizing: border-box;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }}
        body {{
            margin: 0;
            padding: 0;
            font-family: 'DM Sans', sans-serif;
            color: #1a1c1c;
            background: #FAF9F6;
            -webkit-font-smoothing: antialiased;
        }}
        
        /* Slide Canvas (Warm off-white luxury canvas with radial depth) */
        .slide {{
            width: 297mm;
            height: 210mm;
            page-break-after: always;
            position: relative;
            overflow: hidden;
            padding: 16mm 22mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            background: radial-gradient(circle at 10% 20%, rgba(184, 148, 90, 0.05) 0%, transparent 45%), 
                        radial-gradient(circle at 90% 80%, rgba(133, 28, 0, 0.03) 0%, transparent 45%), 
                        #FAF9F6;
        }}
        
        /* Modern Side-bar Gold Accent Line (Styled like a luxury hotel book ribbon) */
        .slide::before {{
            content: '';
            position: absolute;
            left: 8mm;
            top: 15mm;
            bottom: 15mm;
            width: 1px;
            background: #b8945a;
            opacity: 0.6;
        }}
        .slide::after {{
            content: '■';
            position: absolute;
            left: 7.0mm;
            top: 13.5mm;
            font-size: 6px;
            color: #b8945a;
        }}
        
        /* Website-resonant glowing background blur blobs */
        .glow-blob {{
            position: absolute;
            width: 320px;
            height: 320px;
            border-radius: 50%;
            pointer-events: none;
            filter: blur(120px);
            z-index: 1;
        }}
        .glow-blob-primary {{
            top: -120px;
            left: -120px;
            background: rgba(133, 28, 0, 0.05);
        }}
        .glow-blob-secondary {{
            bottom: -120px;
            right: -120px;
            background: rgba(184, 148, 90, 0.05);
        }}

        /* ==========================================================================
           Slide Header & Footer Elements
           ========================================================================== */
        .slide-header {{
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 4mm;
            position: relative;
            z-index: 2;
        }}
        .header-left {{
            display: flex;
            flex-direction: column;
        }}
        .slide-title {{
            font-family: 'Playfair Display', serif;
            font-size: 32px;
            font-weight: 700;
            color: #851c00; /* DineWaves Burgundy */
            margin: 0;
            line-height: 1.1;
            letter-spacing: -0.5px;
        }}
        .slide-subtitle {{
            font-family: 'DM Sans', sans-serif;
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 2px;
            color: #b8945a; /* Champagne Gold */
            text-transform: uppercase;
            margin-top: 5px;
            margin-bottom: 0;
        }}
        
        /* Real Logo matching actual website */
        .logo-box {{
            display: flex;
            align-items: center;
            gap: 10px;
        }}
        .logo-icon {{
            width: 32px;
            height: 32px;
            background: rgba(133, 28, 0, 0.08);
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #851c00;
        }}
        .logo-text {{
            font-family: 'Playfair Display', serif;
            font-size: 19px;
            font-weight: 900;
            letter-spacing: -0.5px;
            color: #1a1c1c;
        }}

        .slide-footer {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-top: 1px solid rgba(133, 28, 0, 0.1);
            padding-top: 4mm;
            font-family: 'DM Sans', sans-serif;
            font-size: 10px;
            color: #64748b;
            position: relative;
            z-index: 2;
        }}
        .footer-left {{
            font-weight: 700;
            color: #1a1c1c;
        }}
        .footer-center {{
            color: #94a3b8;
        }}
        .footer-right {{
            font-weight: 700;
            color: #851c00;
        }}
        
        /* ==========================================================================
           Slide 1: Luxury Light Cover Screen (Resonating perfectly with landing page)
           ========================================================================== */
        .slide.cover {{
            background: radial-gradient(circle at 50% 50%, rgba(184, 148, 90, 0.08) 0%, transparent 60%), #FAF9F6;
            color: #1a1c1c;
            justify-content: center;
            align-items: center;
            padding: 0;
        }}
        .slide.cover::before, .slide.cover::after {{
            display: none;
        }}
        .cover-container {{
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding: 24mm;
            position: relative;
        }}
        /* Cover Grid Pattern matching website hero background */
        .cover-grid {{
            position: absolute;
            inset: 0;
            background: radial-gradient(#851c00 0.75px, transparent 0.75px);
            background-size: 24px_24px;
            opacity: 0.02;
            pointer-events: none;
        }}
        .cover-frame {{
            position: absolute;
            top: 6mm;
            left: 6mm;
            right: 6mm;
            bottom: 6mm;
            border: 1px solid rgba(184, 148, 90, 0.25);
            pointer-events: none;
        }}
        .cover-frame-inner {{
            position: absolute;
            top: 8mm;
            left: 8mm;
            right: 8mm;
            bottom: 8mm;
            border: 0.5px solid rgba(184, 148, 90, 0.1);
            pointer-events: none;
        }}
        
        .cover-logo-center {{
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
            margin-bottom: 2mm;
        }}
        .cover-logo-icon {{
            width: 44px;
            height: 44px;
            background: rgba(133, 28, 0, 0.08);
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #851c00;
        }}
        .cover-brand-text {{
            font-family: 'Playfair Display', serif;
            font-size: 38px;
            font-weight: 900;
            letter-spacing: -0.5px;
            color: #851c00;
            margin-top: 1mm;
        }}
        
        /* Luxury Divider Symbol (♦ Line ♦) */
        .luxury-divider {{
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 15px;
            margin: 1mm 0 4mm 0;
        }}
        .luxury-divider .line {{
            width: 80px;
            height: 0.5px;
            background: rgba(184, 148, 90, 0.4);
        }}
        .luxury-divider .diamond {{
            color: #b8945a;
            font-size: 10px;
        }}

        .cover-lead {{
            font-family: 'Playfair Display', serif;
            font-size: 26px;
            font-weight: 700;
            color: #1a1c1c;
            text-align: center;
            margin-top: 0;
            margin-bottom: 5mm;
            line-height: 1.2;
        }}
        .cover-sublead {{
            font-family: 'DM Sans', sans-serif;
            font-size: 11.5px;
            font-weight: 600;
            color: #b8945a;
            text-align: center;
            letter-spacing: 2.5px;
            text-transform: uppercase;
            margin-top: 0;
            margin-bottom: 7mm;
        }}
        .cover-card {{
            background: #ffffff;
            border: 1px solid rgba(184, 148, 90, 0.3);
            border-radius: 16px;
            padding: 6.5mm 10mm;
            max-width: 200mm;
            margin: 0 auto;
            text-align: center;
        }}
        .cover-card-title {{
            font-family: 'DM Sans', sans-serif;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 2px;
            color: #851c00;
            text-transform: uppercase;
            margin-bottom: 2mm;
        }}
        .cover-card-body {{
            font-size: 12px;
            line-height: 1.6;
            color: #475569;
            margin-bottom: 4mm;
            font-weight: 400;
        }}
        .cover-card-highlight {{
            font-family: 'DM Sans', sans-serif;
            font-size: 13.5px;
            font-weight: 800;
            color: #851c00;
            letter-spacing: 0.5px;
        }}
        .cover-footer {{
            display: flex;
            justify-content: space-between;
            font-size: 10px;
            color: #64748b;
            font-family: 'DM Sans', sans-serif;
        }}
        .cover-footer-item b {{
            color: #1a1c1c;
        }}

        /* ==========================================================================
           Slide 2 & Standard Layout Grid Elements (Visual-First, Low-Text)
           ========================================================================== */
        .content-area {{
            flex-grow: 1;
            display: flex;
            flex-direction: column;
            justify-content: center;
            position: relative;
            z-index: 2;
        }}
        .cards-grid-3 {{
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 6mm;
            align-content: start;
        }}
        
        /* Clean Flat Cards (ZERO Blocky Shadows) */
        .problem-card {{
            background: #ffffff;
            border: 1px solid rgba(133, 28, 0, 0.15);
            border-top: 4px solid #ef4444; /* Alert red */
            border-radius: 16px;
            padding: 6mm;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: space-between;
        }}
        .huge-red-metric {{
            font-family: 'DM Sans', sans-serif;
            font-size: 34px;
            font-weight: 800;
            color: #ef4444;
            letter-spacing: -1px;
            margin: 1mm 0 2mm 0;
        }}
        .problem-subtitle {{
            font-family: 'DM Sans', sans-serif;
            font-size: 13.5px;
            font-weight: 700;
            color: #1a1c1c;
            margin-bottom: 3mm;
        }}
        .problem-bullets {{
            list-style: none;
            padding: 0;
            margin: 0;
            font-size: 12px;
            line-height: 1.5;
            color: #475569;
            text-align: left;
            width: 100%;
        }}
        .problem-bullets li {{
            margin-bottom: 2mm;
            padding-left: 4.5mm;
            position: relative;
        }}
        .problem-bullets li::before {{
            content: '•';
            color: #ef4444;
            font-weight: bold;
            position: absolute;
            left: 0;
        }}

        /* ==========================================================================
           Slide 3: Visual Triple Menu Format Switcher Mockup
           ========================================================================== */
        .solution-split {{
            display: grid;
            grid-template-columns: 1.15fr 1fr;
            gap: 8mm;
            align-items: center;
        }}
        .menu-showcase {{
            background: #111a37; /* Site's secondary dark tint */
            border: 1px solid #b8945a;
            border-radius: 20px;
            padding: 5mm;
            color: #ffffff;
            font-family: 'DM Sans', sans-serif;
        }}
        .menu-tabs {{
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 2mm;
            background: #1e293b;
            padding: 1.5mm;
            border-radius: 10px;
            margin-bottom: 4mm;
        }}
        .menu-tab {{
            background: transparent;
            border: none;
            color: #94a3b8;
            font-size: 10px;
            font-weight: 700;
            padding: 2.5mm 0;
            text-align: center;
            border-radius: 6px;
            cursor: pointer;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }}
        .menu-tab.active {{
            background: #851c00;
            color: #ffffff;
        }}
        .mock-menu-body {{
            background: #ffffff;
            border-radius: 12px;
            padding: 4mm;
            color: #1a1c1c;
            display: flex;
            flex-direction: column;
            gap: 3mm;
        }}
        .mock-menu-header {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #f1f5f9;
            padding-bottom: 2mm;
        }}
        .mock-menu-title {{
            font-size: 12.5px;
            font-weight: 800;
            color: #851c00;
        }}
        .mock-menu-swatch {{
            display: flex;
            gap: 1.5mm;
        }}
        .swatch-dot {{
            width: 8px;
            height: 8px;
            border-radius: 50%;
        }}
        .mock-menu-item {{
            display: flex;
            gap: 3mm;
            align-items: center;
            padding: 2mm;
            border: 1px solid #f1f5f9;
            border-radius: 8px;
            background: #FAF9F6;
        }}
        .mock-item-img {{
            width: 11mm;
            height: 11mm;
            border-radius: 6px;
            background: linear-gradient(135deg, #fbcfe8 0%, #fda4af 100%);
        }}
        .mock-item-info {{
            flex-grow: 1;
        }}
        .mock-item-title {{
            font-size: 11.5px;
            font-weight: 700;
            color: #1a1c1c;
        }}
        .mock-item-desc {{
            font-size: 9.5px;
            color: #64748b;
            margin-top: 0.5mm;
        }}
        .mock-item-price {{
            font-size: 11px;
            font-weight: 800;
            color: #851c00;
        }}
        
        .solution-card-item {{
            background: #ffffff;
            border: 1px solid rgba(133, 28, 0, 0.12);
            border-left: 4px solid #b8945a;
            border-radius: 12px;
            padding: 4.5mm 5.5mm;
            margin-bottom: 3.5mm;
            display: flex;
            gap: 4mm;
            align-items: start;
        }}
        .solution-icon-box {{
            width: 9mm;
            height: 9mm;
            border-radius: 8px;
            background: #FAF5EC;
            border: 0.5px solid rgba(184, 148, 90, 0.3);
            display: flex;
            align-items: center;
            justify-content: center;
            color: #b8945a;
            shrink-0: 1;
        }}
        .solution-text-box {{
            flex-grow: 1;
        }}
        .solution-card-title {{
            font-family: 'DM Sans', sans-serif;
            font-size: 13.5px;
            font-weight: 700;
            color: #1a1c1c;
            margin: 0 0 1mm 0;
        }}
        .solution-card-desc {{
            font-size: 11px;
            line-height: 1.45;
            color: #475569;
            margin: 0;
        }}

        /* ==========================================================================
           Slide 4: Process Flow-chart Layout
           ========================================================================== */
        .flowchart-container {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            padding: 5mm 6mm;
            margin-bottom: 5mm;
        }}
        .flow-node {{
            flex: 1;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            padding: 0 2mm;
        }}
        .flow-icon-circle {{
            width: 11mm;
            height: 11mm;
            border-radius: 50%;
            background: #FAF5EC;
            border: 1px solid #b8945a;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #b8945a;
            margin-bottom: 2mm;
        }}
        .flow-node-title {{
            font-family: 'DM Sans', sans-serif;
            font-size: 11.5px;
            font-weight: 700;
            color: #1a1c1c;
            margin-bottom: 1mm;
        }}
        .flow-node-desc {{
            font-size: 10px;
            line-height: 1.4;
            color: #64748b;
        }}
        .flow-arrow {{
            color: #cbd5e1;
            font-weight: bold;
            font-size: 18px;
            user-select: none;
            padding: 0 2mm;
        }}
        
        /* Kitchen Display System Mockup Container */
        .kds-mockup {{
            background: #111a37;
            border-radius: 12px;
            padding: 4.5mm 5.5mm;
            border: 1px solid rgba(255,255,255,0.08);
        }}
        .kds-header {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 3.5mm;
            border-bottom: 1px solid rgba(255,255,255,0.08);
            padding-bottom: 2.5mm;
        }}
        .kds-header-title {{
            font-family: 'DM Sans', sans-serif;
            font-size: 11.5px;
            font-weight: 700;
            color: #ffffff;
            letter-spacing: 0.5px;
        }}
        .kds-pulse-dot {{
            display: inline-block;
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: #10b981;
            margin-right: 6px;
        }}
        .kds-tickets-container {{
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 4.5mm;
        }}
        .kds-ticket {{
            background: #0B0F19;
            border-radius: 10px;
            padding: 3.5mm 4.5mm;
            border-left: 3.5px solid #b8945a;
        }}
        .kds-ticket.ready {{
            border-left-color: #10b981;
        }}
        .kds-ticket-meta {{
            display: flex;
            justify-content: space-between;
            font-size: 9.5px;
            font-weight: 700;
            color: #94a3b8;
            margin-bottom: 2.5mm;
        }}
        .kds-ticket-meta .badge {{
            background: rgba(184,148,90,0.12);
            color: #b8945a;
            padding: 1px 6px;
            border-radius: 3px;
        }}
        .kds-ticket-meta .badge.ready {{
            background: rgba(16,185,129,0.12);
            color: #10b981;
        }}
        .kds-ticket-items {{
            list-style: none;
            padding: 0;
            margin: 0;
            font-size: 10.5px;
            color: #cbd5e1;
        }}
        .kds-ticket-items li {{
            margin-bottom: 1.5mm;
        }}
        .kds-ticket-items .mod {{
            color: #fb923c;
            font-size: 9.5px;
            font-style: italic;
        }}

        /* ==========================================================================
           Slide 5: CRM Split Layout (Stunning Luxury VIP Card)
           ========================================================================== */
        .crm-split {{
            display: grid;
            grid-template-columns: 1fr 1.15fr;
            gap: 8mm;
            align-items: stretch;
            margin-bottom: 2mm;
        }}
        .crm-vip-container {{
            background: linear-gradient(135deg, #0e1321 0%, #172035 100%);
            border: 2px solid #b8945a;
            border-radius: 20px;
            padding: 7mm 8mm;
            color: #ffffff;
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }}
        .crm-vip-glow {{
            position: absolute;
            top: -20%;
            right: -20%;
            width: 70%;
            height: 70%;
            background: radial-gradient(circle, rgba(184, 148, 90, 0.12) 0%, transparent 70%);
            pointer-events: none;
        }}
        .vip-title {{
            font-family: 'DM Sans', sans-serif;
            font-size: 11px;
            font-weight: 800;
            color: #b8945a;
            letter-spacing: 2.5px;
            text-transform: uppercase;
            margin-bottom: 4mm;
        }}
        .vip-name-row {{
            margin-bottom: 5mm;
        }}
        .vip-label {{
            font-family: 'DM Sans', sans-serif;
            font-size: 8.5px;
            font-weight: 700;
            color: #64748b;
            letter-spacing: 1px;
            text-transform: uppercase;
            margin-bottom: 1mm;
        }}
        .vip-val {{
            font-family: 'Playfair Display', serif;
            font-size: 26px;
            font-weight: 700;
            color: #ffffff;
            line-height: 1.1;
        }}
        .vip-cohort {{
            display: inline-block;
            background: rgba(16, 185, 129, 0.15);
            border: 0.5px solid rgba(16, 185, 129, 0.4);
            color: #10b981;
            font-family: 'DM Sans', sans-serif;
            font-size: 8.5px;
            font-weight: 800;
            padding: 2px 6px;
            border-radius: 4px;
            margin-left: 8px;
            vertical-align: middle;
            text-transform: uppercase;
        }}
        .vip-details-grid {{
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 4mm;
            border-top: 1px solid rgba(184, 148, 90, 0.2);
            padding-top: 4mm;
        }}
        .vip-detail-item {{
            display: flex;
            flex-direction: column;
        }}
        .vip-detail-val {{
            font-family: 'DM Sans', sans-serif;
            font-size: 13.5px;
            font-weight: 700;
            color: #ffffff;
        }}
        .vip-detail-val.gold {{
            color: #fef3c7;
        }}
        
        /* Simulated Cohort Dashboard on Slide 5 Right */
        .crm-dashboard-panel {{
            background: #ffffff;
            border: 1px solid rgba(133, 28, 0, 0.15);
            border-top: 4.5px solid #851c00;
            border-radius: 18px;
            padding: 6mm 7.5mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }}
        .dashboard-header {{
            font-family: 'DM Sans', sans-serif;
            font-size: 15px;
            font-weight: 700;
            color: #1a1c1c;
            margin-bottom: 4mm;
        }}
        .dashboard-metrics-grid {{
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 3mm;
            margin-bottom: 5mm;
        }}
        .db-metric-card {{
            background: #FAF9F6;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 3mm;
            text-align: center;
        }}
        .db-metric-label {{
            font-size: 9px;
            font-weight: 700;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }}
        .db-metric-val {{
            font-family: 'DM Sans', sans-serif;
            font-size: 20px;
            font-weight: 800;
            color: #1a1c1c;
            margin-top: 1mm;
        }}
        .db-metric-val.green {{ color: #10b981; }}
        .db-metric-val.gold {{ color: #b8945a; }}
        
        .segment-bar-container {{
            margin-bottom: 4mm;
        }}
        .segment-bar-labels {{
            display: flex;
            justify-content: space-between;
            font-size: 10px;
            font-weight: 700;
            color: #64748b;
            margin-bottom: 1.5mm;
        }}
        .segment-bar-line {{
            height: 8px;
            background: #e2e8f0;
            border-radius: 99px;
            overflow: hidden;
            display: flex;
        }}
        .bar-slice {{
            height: 100%;
        }}
        .bar-slice.vip {{ background: #b8945a; width: 35%; }}
        .bar-slice.active {{ background: #851c00; width: 45%; }}
        .bar-slice.slipping {{ background: #94a3b8; width: 20%; }}

        /* ==========================================================================
           Slide 6: SaaS Pricing (Modern Side-by-Side Cards)
           ========================================================================== */
        .pricing-deck {{
            display: grid;
            grid-template-columns: 1fr 1.15fr 1fr;
            gap: 6mm;
            align-items: stretch;
            flex-grow: 1;
            margin-bottom: 2mm;
        }}
        .pricing-card {{
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            padding: 6mm 7mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            position: relative;
        }}
        .pricing-card.highlight {{
            background: #FAF5EC;
            border: 2px solid #b8945a;
            transform: scale(1.02);
        }}
        .popular-badge {{
            position: absolute;
            top: -11px;
            right: 8mm;
            background: #851c00;
            color: #ffffff;
            font-family: 'DM Sans', sans-serif;
            font-size: 8px;
            font-weight: 800;
            letter-spacing: 1px;
            padding: 2.5px 12px;
            border-radius: 99px;
            text-transform: uppercase;
        }}
        .pricing-card-header {{
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 4mm;
            margin-bottom: 4mm;
        }}
        .pricing-card.highlight .pricing-card-header {{
            border-bottom: 1px solid rgba(184, 148, 90, 0.2);
        }}
        .plan-name {{
            font-family: 'DM Sans', sans-serif;
            font-size: 15px;
            font-weight: 800;
            color: #1a1c1c;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }}
        .plan-name.gold {{
            color: #851c00;
        }}
        .plan-price {{
            font-family: 'DM Sans', sans-serif;
            font-size: 30px;
            font-weight: 800;
            color: #1a1c1c;
            margin-top: 2mm;
            margin-bottom: 1mm;
        }}
        .plan-price.gold {{
            color: #851c00;
        }}
        .plan-price span {{
            font-size: 11px;
            font-weight: 500;
            color: #64748b;
        }}
        .plan-price.gold span {{
            color: #851c00;
        }}
        .plan-target {{
            font-size: 11px;
            color: #64748b;
            font-weight: 500;
        }}
        .plan-features-list {{
            list-style: none;
            margin: 0;
            padding: 0;
        }}
        .plan-features-list li {{
            font-size: 11px;
            color: #475569;
            margin-bottom: 2.5mm;
            padding-left: 5mm;
            position: relative;
        }}
        .plan-features-list li::before {{
            content: '✓';
            color: #10b981;
            font-weight: 800;
            position: absolute;
            left: 0;
        }}
        .plan-features-list li.not-avail {{
            color: #94a3b8;
        }}
        .plan-features-list li.not-avail::before {{
            content: '✗';
            color: #ef4444;
        }}
        
        .plan-action-btn {{
            background: #1e293b;
            color: #ffffff;
            border: none;
            border-radius: 8px;
            padding: 2.5mm 0;
            font-family: 'DM Sans', sans-serif;
            font-size: 10.5px;
            font-weight: 800;
            letter-spacing: 1px;
            text-transform: uppercase;
            text-align: center;
            width: 100%;
            margin-top: 4mm;
            cursor: pointer;
        }}
        .plan-action-btn.gold {{
            background: #851c00;
        }}

        /* ==========================================================================
           Slide 7: ROI Blueprint (Split Column Value Statement)
           ========================================================================== */
        .roi-split {{
            display: grid;
            grid-template-columns: 1.15fr 1fr;
            gap: 8mm;
            align-items: center;
            flex-grow: 1;
        }}
        .table-roi {{
            width: 100%;
            border-collapse: collapse;
            font-size: 12.5px;
            background: #ffffff;
            border-radius: 12px;
            overflow: hidden;
            border: 1px solid #e2e8f0;
        }}
        .table-roi th {{
            background: #1e293b;
            color: #ffffff;
            padding: 3.5mm 5mm;
            font-family: 'DM Sans', sans-serif;
            font-size: 10.5px;
            font-weight: 700;
            letter-spacing: 1px;
            text-transform: uppercase;
            border: none;
        }}
        .table-roi th.text-left {{ text-align: left; }}
        .table-roi th.text-center {{ text-align: center; }}
        
        .table-roi td {{
            padding: 3.2mm 5mm;
            border-bottom: 1px solid #f1f5f9;
            color: #334155;
            vertical-align: middle;
        }}
        .table-roi td.bold {{
            font-weight: 700;
            color: #1a1c1c;
        }}
        .table-roi td.text-center {{ text-align: center; }}
        .table-roi td.green {{
            color: #10b981;
            font-weight: 700;
        }}
        
        /* Highlight value gains container right-side card */
        .roi-summary-card {{
            background: linear-gradient(135deg, #0e1321 0%, #172035 100%);
            border: 2px solid #b8945a;
            border-radius: 18px;
            padding: 7mm 5mm;
            color: #ffffff;
            text-align: center;
            display: flex;
            flex-direction: column;
            justify-content: center;
            height: 100%;
        }}
        .roi-summary-val {{
            font-family: 'DM Sans', sans-serif;
            font-size: 42px;
            font-weight: 800;
            color: #10b981;
            margin: 1.5mm 0;
        }}
        
        /* Interactive CSS Bar Chart inside ROI slide */
        .roi-chart-bar {{
            display: flex;
            align-items: center;
            gap: 3mm;
            margin-top: 3mm;
            font-size: 10.5px;
        }}
        .chart-label {{
            width: 75px;
            text-align: right;
            font-weight: 700;
            color: #94a3b8;
        }}
        .chart-track {{
            flex-grow: 1;
            height: 6px;
            background: rgba(255,255,255,0.08);
            border-radius: 99px;
            overflow: hidden;
        }}
        .chart-fill {{
            height: 100%;
            background: #b8945a;
            border-radius: 99px;
        }}

        /* ==========================================================================
           Slide 8: Next Steps (Dual Premium Cards with Timeline)
           ========================================================================== */
        .onboard-grid {{
            display: grid;
            grid-template-columns: 1fr 1.15fr;
            gap: 8mm;
            align-items: stretch;
            margin-bottom: 2mm;
        }}
        .onboard-left-card {{
            background: #ffffff;
            border: 1px solid rgba(133, 28, 0, 0.15);
            border-top: 4px solid #851c00;
            border-radius: 16px;
            padding: 6.5mm 8mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }}
        
        /* Timeline List layout on slide 8 */
        .timeline-steps {{
            display: flex;
            flex-direction: column;
            gap: 3.5mm;
            margin-bottom: 4mm;
        }}
        .timeline-step-row {{
            display: flex;
            gap: 4mm;
            align-items: start;
        }}
        .timeline-step-badge {{
            background: #851c00;
            color: #ffffff;
            font-family: 'DM Sans', sans-serif;
            font-size: 9px;
            font-weight: 800;
            padding: 1.5px 6px;
            border-radius: 4px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            shrink-0: 1;
        }}
        .timeline-step-text {{
            font-size: 12px;
            line-height: 1.45;
            color: #475569;
        }}
        .timeline-step-text b {{
            color: #1a1c1c;
        }}
        
        .contact-grid {{
            display: grid;
            grid-template-columns: auto 1fr;
            gap: 3.5mm 6mm;
            font-size: 12.5px;
            color: #475569;
            border-top: 1px solid #f1f5f9;
            padding-top: 3.5mm;
        }}
        .contact-label {{
            font-weight: 700;
            color: #1a1c1c;
            font-family: 'DM Sans', sans-serif;
        }}
        .contact-val {{
            color: #851c00;
            font-weight: 600;
        }}
        
        .onboard-right-card {{
            background: #FAF5EC;
            border: 2px solid #b8945a;
            border-radius: 16px;
            padding: 7mm 8mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }}
        .incentive-title {{
            font-family: 'DM Sans', sans-serif;
            font-size: 16px;
            font-weight: 800;
            color: #851c00;
            margin: 0 0 3mm 0;
            letter-spacing: 0.5px;
            text-transform: uppercase;
        }}
        .incentive-body {{
            font-size: 12.5px;
            line-height: 1.6;
            color: #475569;
            margin: 0;
        }}
        .incentive-body b {{
            color: #1a1c1c;
        }}
    </style>
</head>
<body>

    <!-- ==========================================================================
         Slide 1: Luxury Light Cover Screen
         ========================================================================== -->
    <div class="slide cover">
        <div class="cover-grid"></div>
        <div class="cover-frame"></div>
        <div class="cover-frame-inner"></div>
        <div class="cover-container">
            <div></div> <!-- Spacer -->
            
            <div style="margin-top: -6mm;">
                <!-- Real Logo representation exactly matching the real website -->
                <div class="cover-logo-center">
                    <div class="cover-logo-icon">
                        <span class="material-symbols-outlined" style="font-size: 32px;">restaurant_menu</span>
                    </div>
                    <span class="cover-brand-text">DineWaves</span>
                </div>
                
                <!-- Luxury Divider Symbol -->
                <div class="luxury-divider">
                    <span class="line"></span>
                    <span class="diamond">♦</span>
                    <span class="line"></span>
                </div>
                
                <h1 class="cover-lead">Premium Guest Intelligence &amp; Digital QR Menu Ecosystem</h1>
                <p class="cover-sublead">Modernizing Floor Operations &bull; Direct To Diner CRM Retargeting</p>
                
                <div class="cover-card">
                    <h2 class="cover-card-title">Disrupting F&amp;B SaaS Operations</h2>
                    <p class="cover-card-body">
                        Eliminating recurring printing overheads, accelerating floor service turnovers, <br>
                        and empowering strategic owners with secure, direct retargeting cohorts.
                    </p>
                    <p class="cover-card-highlight">₹5,36,000+ Annual Restored Margins &bull; +20% Average Order Growth</p>
                </div>
            </div>
            
            <div class="cover-footer">
                <div class="cover-footer-item">TARGET: <b>Strategic Restaurant Owners &amp; Franchises</b></div>
                <div class="cover-footer-item">DATE: <b>{current_date}</b></div>
                <div class="cover-footer-item">PORTAL: <b>www.dinewaves.com</b></div>
            </div>
        </div>
    </div>

    <!-- ==========================================================================
         Slide 2: The Operations Bottleneck (The Problem - Highly Visual)
         ========================================================================== -->
    <div class="slide">
        <!-- Glowing background blurs mimicking website -->
        <div class="glow-blob glow-blob-primary"></div>
        <div class="glow-blob glow-blob-secondary"></div>
        
        <div class="slide-header">
            <div class="header-left">
                <h2 class="slide-title">The Operations &amp; Growth Bottleneck</h2>
                <h3 class="slide-subtitle">The Multi-Billion Dollar Friction in Modern Restaurant Operations</h3>
            </div>
            <!-- Real Logo in Header -->
            <div class="logo-box">
                <div class="logo-icon">
                    <span class="material-symbols-outlined" style="font-size: 20px;">restaurant_menu</span>
                </div>
                <span class="logo-text">DineWaves</span>
            </div>
        </div>
        
        <div class="content-area">
            <div class="cards-grid-3">
                <!-- Card 1 -->
                <div class="problem-card">
                    <div class="huge-red-metric">₹1,80,000</div>
                    <div class="problem-subtitle">Annual Menu Printing Leaks</div>
                    <ul class="problem-bullets">
                        <li><b>High recurring costs:</b> Regular print agency design, setup, and logistics fees.</li>
                        <li><b>Prestige damage:</b> Heavily worn, dirty menu cards ruin diner brand experience.</li>
                    </ul>
                </div>
                
                <!-- Card 2 -->
                <div class="problem-card">
                    <div class="huge-red-metric">7 Days</div>
                    <div class="problem-subtitle">Delayed Dishes &amp; Price Edits</div>
                    <ul class="problem-bullets">
                        <li><b>Wasted kitchen resources:</b> Sold-out dishes remain visible to customers.</li>
                        <li><b>Ingredients leakage:</b> Unable to adapt pricing dynamically during seasonal shifts.</li>
                    </ul>
                </div>
                
                <!-- Card 3 -->
                <div class="problem-card">
                    <div class="huge-red-metric">99%</div>
                    <div class="problem-subtitle">Dine-In Patrons Anonymous</div>
                    <ul class="problem-bullets">
                        <li><b>Zero data capture:</b> Blindly relying on expensive ads to attract repeat diners.</li>
                        <li><b>No direct line:</b> Missed customer relationships due to manual logbook failures.</li>
                    </ul>
                </div>
            </div>
        </div>
        
        <div class="slide-footer">
            <div class="footer-left">Section 01: Context &amp; Friction</div>
            <div class="footer-center">DineWaves SaaS Pitch Deck</div>
            <div class="footer-right">Slide 2 of 8</div>
        </div>
    </div>

    <!-- ==========================================================================
         Slide 3: The DineWaves Solution (Interactive Showcase Layout)
         ========================================================================== -->
    <div class="slide">
        <div class="glow-blob glow-blob-primary"></div>
        <div class="glow-blob glow-blob-secondary"></div>
        
        <div class="slide-header">
            <div class="header-left">
                <h2 class="slide-title">The DineWaves Complete Solution</h2>
                <h3 class="slide-subtitle">A Unified Digital Experience Tailored for Exceptional Hospitality</h3>
            </div>
            <!-- Real Logo in Header -->
            <div class="logo-box">
                <div class="logo-icon">
                    <span class="material-symbols-outlined" style="font-size: 20px;">restaurant_menu</span>
                </div>
                <span class="logo-text">DineWaves</span>
            </div>
        </div>
        
        <div class="content-area">
            <div class="solution-split">
                <!-- Left Menu Swapper Mockup (Matches website UI component) -->
                <div class="menu-showcase">
                    <div class="menu-tabs">
                        <div class="menu-tab active">Digital QR</div>
                        <div class="menu-tab">One-Click PDF</div>
                        <div class="menu-tab">Booklet Flip</div>
                    </div>
                    
                    <div class="mock-menu-body">
                        <div class="mock-menu-header">
                            <span class="mock-menu-title">THE GOLDEN FORK MENU</span>
                            <div class="mock-menu-swatch">
                                <span class="swatch-dot" style="background:#851c00;"></span>
                                <span class="swatch-dot" style="background:#b8945a;"></span>
                                <span class="swatch-dot" style="background:#8bb380;"></span>
                            </div>
                        </div>
                        
                        <div class="mock-menu-item">
                            <div class="mock-item-img"></div>
                            <div class="mock-item-info">
                                <div class="mock-item-title">Signature Truffle Pizza</div>
                                <div class="mock-item-desc">Fresh sourdough, white truffle oil, wild mushrooms</div>
                            </div>
                            <div class="mock-item-price">₹850</div>
                        </div>
                    </div>
                </div>
                
                <!-- Right Side Structured Value list -->
                <div>
                    <!-- Solution Item 1 -->
                    <div class="solution-card-item">
                        <div class="solution-icon-box">
                            <span class="material-symbols-outlined" style="font-size: 18px;">palette</span>
                        </div>
                        <div class="solution-text-box">
                            <h4 class="solution-card-title">10+ Premium Curated Themes</h4>
                            <p class="solution-card-desc">Translucent <i>White Glass</i>, <i>Sunset Blush</i>, and deep <i>Obsidian</i> presets designed to instantly blend with your interior decors.</p>
                        </div>
                    </div>
                    <!-- Solution Item 2 -->
                    <div class="solution-card-item">
                        <div class="solution-icon-box">
                            <span class="material-symbols-outlined" style="font-size: 18px;">speed</span>
                        </div>
                        <div class="solution-text-box">
                            <h4 class="solution-card-title">&lt; 2s Rapid Load, No App Required</h4>
                            <p class="solution-card-desc">No App Store down-times or registry screens. Guests scan and discovery items immediately on any mobile browser.</p>
                        </div>
                    </div>
                    <!-- Solution Item 3 -->
                    <div class="solution-card-item">
                        <div class="solution-icon-box">
                            <span class="material-symbols-outlined" style="font-size: 18px;">qr_code_2</span>
                        </div>
                        <div class="solution-text-box">
                            <h4 class="solution-card-title">Instant Back-Office Dashboard</h4>
                            <p class="solution-card-desc">Edit price ranges, modify dishes, or toggle sold-out availability states in <b>under 30 seconds</b> from any smartphone.</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        
        <div class="slide-footer">
            <div class="footer-left">Section 02: Platform &amp; Customization</div>
            <div class="footer-center">DineWaves SaaS Pitch Deck</div>
            <div class="footer-right">Slide 3 of 8</div>
        </div>
    </div>

    <!-- ==========================================================================
         Slide 4: Integrated Table Ordering & KDS Flow (Flow-chart & UI Mockup)
         ========================================================================== -->
    <div class="slide">
        <div class="glow-blob glow-blob-primary"></div>
        <div class="glow-blob glow-blob-secondary"></div>
        
        <div class="slide-header">
            <div class="header-left">
                <h2 class="slide-title">Integrated Table Ordering &amp; KDS Flow</h2>
                <h3 class="slide-subtitle">Connecting Dining Room Scans Directly to Kitchen Displays and Invoicing</h3>
            </div>
            <!-- Real Logo in Header -->
            <div class="logo-box">
                <div class="logo-icon">
                    <span class="material-symbols-outlined" style="font-size: 20px;">restaurant_menu</span>
                </div>
                <span class="logo-text">DineWaves</span>
            </div>
        </div>
        
        <div class="content-area">
            <!-- Flowchart Row -->
            <div class="flowchart-container">
                <!-- Node 1 -->
                <div class="flow-node">
                    <div class="flow-icon-circle">
                        <span class="material-symbols-outlined" style="font-size: 20px;">qr_code_2</span>
                    </div>
                    <div class="flow-node-title">1. Scan Table QR</div>
                    <div class="flow-node-desc">Guest opens menu on table in under 2 seconds.</div>
                </div>
                <div class="flow-arrow">›</div>
                <!-- Node 2 -->
                <div class="flow-node">
                    <div class="flow-icon-circle">
                        <span class="material-symbols-outlined" style="font-size: 20px;">payments</span>
                    </div>
                    <div class="flow-node-title">2. Order &amp; Pay</div>
                    <div class="flow-node-desc">Customizes modifiers and pays instantly.</div>
                </div>
                <div class="flow-arrow">›</div>
                <!-- Node 3 -->
                <div class="flow-node">
                    <div class="flow-icon-circle">
                        <span class="material-symbols-outlined" style="font-size: 20px;">restaurant</span>
                    </div>
                    <div class="flow-node-title">3. Chef KDS Feed</div>
                    <div class="flow-node-desc">Kitchen display shows preparing timers.</div>
                </div>
                <div class="flow-arrow">›</div>
                <!-- Node 4 -->
                <div class="flow-node">
                    <div class="flow-icon-circle">
                        <span class="material-symbols-outlined" style="font-size: 20px;">receipt_long</span>
                    </div>
                    <div class="flow-node-title">4. Instant Invoice</div>
                    <div class="flow-node-desc">Generates automatic PDF receipt to diner email.</div>
                </div>
            </div>
            
            <!-- KDS Active Feed screen (Simulated UI Mockup) -->
            <div class="kds-mockup">
                <div class="kds-header">
                    <span class="kds-header-title">Active Kitchen Feeds</span>
                    <div>
                        <span class="kds-pulse-dot"></span>
                        <span style="font-size: 10px; color: #10b981; font-weight: 700; text-transform: uppercase;">KDS Connected</span>
                    </div>
                </div>
                
                <div class="kds-tickets-container">
                    <!-- Ticket 1 -->
                    <div class="kds-ticket">
                        <div class="kds-ticket-meta">
                            <span>TABLE 14</span>
                            <span class="badge">PREPARING (4m)</span>
                        </div>
                        <ul class="kds-ticket-items">
                            <li>• <b>1x</b> Signature Truffle Pizza <span class="mod">- Extra White Truffle Oil</span></li>
                            <li>• <b>2x</b> Sunset Blush Mocktails</li>
                        </ul>
                    </div>
                    <!-- Ticket 2 -->
                    <div class="kds-ticket ready">
                        <div class="kds-ticket-meta">
                            <span>TABLE 8</span>
                            <span class="badge ready">READY TO SERVE</span>
                        </div>
                        <ul class="kds-ticket-items">
                            <li>• <b>1x</b> Margherita Classica Pizza <span class="mod">- Basil Topping</span></li>
                            <li>• <b>1x</b> Garlic Parmesan Wings</li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
        
        <div class="slide-footer">
            <div class="footer-left">Section 03: Fulfillment &amp; Workflow</div>
            <div class="footer-center">DineWaves SaaS Pitch Deck</div>
            <div class="footer-right">Slide 4 of 8</div>
        </div>
    </div>

    <!-- ==========================================================================
         Slide 5: Advanced Guest Intelligence & CRM (Live Dashboard Overhaul)
         ========================================================================== -->
    <div class="slide">
        <div class="glow-blob glow-blob-primary"></div>
        <div class="glow-blob glow-blob-secondary"></div>
        
        <div class="slide-header">
            <div class="header-left">
                <h2 class="slide-title">Advanced Guest Intelligence &amp; CRM</h2>
                <h3 class="slide-subtitle">From Anonymous Diners to Actionable Customer Cohorts</h3>
            </div>
            <!-- Real Logo in Header -->
            <div class="logo-box">
                <div class="logo-icon">
                    <span class="material-symbols-outlined" style="font-size: 20px;">restaurant_menu</span>
                </div>
                <span class="logo-text">DineWaves</span>
            </div>
        </div>
        
        <div class="content-area">
            <div class="crm-split">
                <!-- Left VIP Card -->
                <div class="crm-vip-container">
                    <div class="crm-vip-glow"></div>
                    
                    <div class="vip-title">DineWaves VIP Member Card</div>
                    
                    <div class="vip-name-row">
                        <div class="vip-label">Member Name</div>
                        <div class="vip-val">Aravind Sharma<span class="vip-cohort">VIP / High Frequency</span></div>
                    </div>
                    
                    <div style="margin-bottom: 5mm;">
                        <div class="vip-label">Secure Contact Cohort</div>
                        <div style="font-family: 'DM Sans', sans-serif; font-size: 15px; font-weight: 700; color: #ffffff;">+91-73873xx003</div>
                    </div>
                    
                    <div class="vip-details-grid">
                        <div class="vip-detail-item">
                            <div class="vip-label">Visit Frequency</div>
                            <div class="vip-detail-val">24 Scans</div>
                        </div>
                        <div class="vip-detail-item">
                            <div class="vip-label">Lifetime Value</div>
                            <div class="vip-detail-val gold">₹18,400 Spend</div>
                        </div>
                        <div class="vip-detail-item" style="grid-column: span 2; margin-top: 2px;">
                            <div class="vip-label">Preferred Selection</div>
                            <div class="vip-detail-val">Signature Truffle Pizza</div>
                        </div>
                    </div>
                </div>
                
                <!-- Right Side Cohort Dashboard Panel Mockup -->
                <div class="crm-dashboard-panel">
                    <div class="dashboard-header">DineWaves Owner Analytics Panel</div>
                    
                    <div class="dashboard-metrics-grid">
                        <div class="db-metric-card">
                            <div class="db-metric-label">VIP Cohort</div>
                            <div class="db-metric-val gold">142</div>
                        </div>
                        <div class="db-metric-card">
                            <div class="db-metric-label">Active Guests</div>
                            <div class="db-metric-val green">310</div>
                        </div>
                        <div class="db-metric-card">
                            <div class="db-metric-label">Slipping</div>
                            <div class="db-metric-val" style="color: #ef4444;">45</div>
                        </div>
                    </div>
                    
                    <div class="segment-bar-container">
                        <div class="segment-bar-labels">
                            <span>Segment Distribution</span>
                            <span>VIP (35%) • Active (45%) • Slipping (20%)</span>
                        </div>
                        <div class="segment-bar-line">
                            <span class="bar-slice vip"></span>
                            <span class="bar-slice active"></span>
                            <span class="bar-slice slipping"></span>
                        </div>
                    </div>
                    
                    <p class="solution-card-desc" style="font-size: 11px; color: #64748b; line-height: 1.5; margin: 0; border-top: 1px solid #f1f5f9; padding-top: 3.5mm;">
                        <b>🔒 100% Data Portability:</b> Filter target cohorts, export fully compliant CSV contacts in 1 click, and trigger campaigns on WhatsApp/SMS broadcasters without transaction commission.
                    </p>
                </div>
            </div>
        </div>
        
        <div class="slide-footer">
            <div class="footer-left">Section 04: Customer Intelligence &amp; Data Control</div>
            <div class="footer-center">DineWaves SaaS Pitch Deck</div>
            <div class="footer-right">Slide 5 of 8</div>
        </div>
    </div>

    <!-- ==========================================================================
         Slide 6: SaaS Pricing Disruption
         ========================================================================== -->
    <div class="slide">
        <div class="glow-blob glow-blob-primary"></div>
        <div class="glow-blob glow-blob-secondary"></div>
        
        <div class="slide-header">
            <div class="header-left">
                <h2 class="slide-title">SaaS Pricing Disruption</h2>
                <h3 class="slide-subtitle">Flat Transparent Pricing with Massive Value Advantage</h3>
            </div>
            <!-- Real Logo in Header -->
            <div class="logo-box">
                <div class="logo-icon">
                    <span class="material-symbols-outlined" style="font-size: 20px;">restaurant_menu</span>
                </div>
                <span class="logo-text">DineWaves</span>
            </div>
        </div>
        
        <div class="content-area">
            <div class="pricing-deck">
                <!-- Standard Plan -->
                <div class="pricing-card">
                    <div class="pricing-card-header">
                        <div class="plan-name">Standard Plan</div>
                        <div class="plan-price">₹600 <span>/ month</span></div>
                        <div class="plan-target">Bakeries, Cafés &amp; Small Venues</div>
                    </div>
                    
                    <ul class="plan-features-list">
                        <li>1 Custom Visual Theme</li>
                        <li>Interactive Digital QR Menu</li>
                        <li>PDF Menu Upload (1-Click)</li>
                        <li>Basic Analytics &amp; Views</li>
                        <li class="not-avail">Table Ordering &amp; KDS Flow</li>
                        <li class="not-avail">Team Role-Based Access</li>
                    </ul>
                    
                    <button class="plan-action-btn">Get Started</button>
                </div>
                
                <!-- Pro Plan -->
                <div class="pricing-card highlight">
                    <div class="popular-badge">Best Value</div>
                    <div class="pricing-card-header">
                        <div class="plan-name gold">Pro Plan</div>
                        <div class="plan-price gold">₹800 <span>/ month</span></div>
                        <div class="plan-target">Full-Service &amp; Established Venues</div>
                    </div>
                    
                    <ul class="plan-features-list">
                        <li><b>10+ Premium Visual Themes</b></li>
                        <li><b>Bespoke QR Styles &amp; Logos</b></li>
                        <li><b>✓ Table Ordering &amp; Modifier Flow</b></li>
                        <li><b>✓ Full Kitchen Display (KDS)</b></li>
                        <li><b>✓ Detailed Guest Profiles (CRM)</b></li>
                        <li class="not-avail">Multi-Location Console</li>
                    </ul>
                    
                    <button class="plan-action-btn gold">Select Pro Plan</button>
                </div>
                
                <!-- Premium Plan -->
                <div class="pricing-card">
                    <div class="pricing-card-header">
                        <div class="plan-name">Premium Plan</div>
                        <div class="plan-price">₹1,200 <span>/ month</span></div>
                        <div class="plan-target">Premium Chains, Franchises &amp; Groups</div>
                    </div>
                    
                    <ul class="plan-features-list">
                        <li><b>All Themes + Custom CSS Editor</b></li>
                        <li><b>✓ Unlimited Table Order Stations</b></li>
                        <li><b>✓ Cross-Location CRM Analytics</b></li>
                        <li><b>✓ Role-Based Access (RBAC) + Logs</b></li>
                        <li><b>✓ Unlimited Locations Manager</b></li>
                        <li><b>✓ Custom Domain Support</b></li>
                    </ul>
                    
                    <button class="plan-action-btn">Contact Sales</button>
                </div>
            </div>
        </div>
        
        <div class="slide-footer">
            <div class="footer-left">Section 05: Pricing Architecture</div>
            <div class="footer-center">DineWaves SaaS Pitch Deck</div>
            <div class="footer-right">Slide 6 of 8</div>
        </div>
    </div>

    <!-- ==========================================================================
         Slide 7: Return on Investment (ROI) Blueprint (Dual Financial Graphs)
         ========================================================================== -->
    <div class="slide">
        <div class="glow-blob glow-blob-primary"></div>
        <div class="glow-blob glow-blob-secondary"></div>
        
        <div class="slide-header">
            <div class="header-left">
                <h2 class="slide-title">Return on Investment (ROI) Blueprint</h2>
                <h3 class="slide-subtitle">Driving Growth &amp; Recovering Operational Margins</h3>
            </div>
            <!-- Real Logo in Header -->
            <div class="logo-box">
                <div class="logo-icon">
                    <span class="material-symbols-outlined" style="font-size: 20px;">restaurant_menu</span>
                </div>
                <span class="logo-text">DineWaves</span>
            </div>
        </div>
        
        <div class="content-area">
            <div class="roi-split">
                <!-- Left Side Ledger Table (No Closed Grids) -->
                <table class="table-roi">
                    <thead>
                        <tr>
                            <th class="text-left" style="width: 38%;">Cost Category</th>
                            <th class="text-center" style="width: 31%;">Traditional Method</th>
                            <th class="text-center" style="width: 31%;">DineWaves Ecosystem</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td class="bold">Menu Printing Overheads</td>
                            <td class="text-center">₹5,000 / month average</td>
                            <td class="text-center green">₹0 (100% digital updates)</td>
                        </tr>
                        <tr>
                            <td class="bold">Item &amp; Price Updates</td>
                            <td class="text-center">₹3,000 / design change average</td>
                            <td class="text-center green">₹0 (Instant dashboard edit)</td>
                        </tr>
                        <tr>
                            <td class="bold">Order Entry Labor Costs</td>
                            <td class="text-center">2 Floor staff (₹30,000/mo)</td>
                            <td class="text-center green">Automated scans (1 Runner)</td>
                        </tr>
                        <tr>
                            <td class="bold">Sensory &amp; Visual Upsells</td>
                            <td class="text-center">Waiter dependent (Static cards)</td>
                            <td class="text-center green">Visual prompt engine + Book flips</td>
                        </tr>
                        <tr>
                            <td class="bold">CRM Customer Retention</td>
                            <td class="text-center">Manual logbook or none</td>
                            <td class="text-center green">Automated 1-Click exports</td>
                        </tr>
                    </tbody>
                </table>
                
                <!-- Right Side Value Card with CSS Bar Chart -->
                <div class="roi-summary-card">
                    <div class="vip-title" style="color: #b8945a; margin-bottom: 1.5mm;">ANNUAL VALUE UNLOCKED</div>
                    <div class="roi-summary-val">₹5.36L</div>
                    
                    <div style="margin-top: 2mm; text-align: left; padding: 0 2mm;">
                        <div class="roi-chart-bar">
                            <span class="chart-label">Menu print</span>
                            <div class="chart-track"><div class="chart-fill" style="width: 11%;"></div></div>
                        </div>
                        <div class="roi-chart-bar">
                            <span class="chart-label">Labor save</span>
                            <div class="chart-track"><div class="chart-fill" style="width: 67%; background: #10b981;"></div></div>
                        </div>
                        <div class="roi-chart-bar">
                            <span class="chart-label">Upsell add</span>
                            <div class="chart-track"><div class="chart-fill" style="width: 15%;"></div></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        
        <div class="slide-footer">
            <div class="footer-left">Section 06: Cost Recovery &amp; Financial Blueprint</div>
            <div class="footer-center">DineWaves SaaS Pitch Deck</div>
            <div class="footer-right">Slide 7 of 8</div>
        </div>
    </div>

    <!-- ==========================================================================
         Slide 8: Next Steps & Rapid Onboarding (Timeline & Offers)
         ========================================================================== -->
    <div class="slide">
        <div class="glow-blob glow-blob-primary"></div>
        <div class="glow-blob glow-blob-secondary"></div>
        
        <div class="slide-header">
            <div class="header-left">
                <h2 class="slide-title">Strategic Partnership &amp; Next Steps</h2>
                <h3 class="slide-subtitle">Strategic Deployment and Onboarding in Under 24 Hours</h3>
            </div>
            <!-- Real Logo in Header -->
            <div class="logo-box">
                <div class="logo-icon">
                    <span class="material-symbols-outlined" style="font-size: 20px;">restaurant_menu</span>
                </div>
                <span class="logo-text">DineWaves</span>
            </div>
        </div>
        
        <div class="content-area">
            <div class="onboard-grid">
                <!-- Left Card with Launch Timeline -->
                <div class="onboard-left-card">
                    <div class="timeline-steps">
                        <!-- Step 1 -->
                        <div class="timeline-step-row">
                            <span class="timeline-step-badge">Phase 01</span>
                            <div class="timeline-step-text"><b>Live Screen-Share walkthrough:</b> Connect with our onboarding concierges for a 1-on-1 portal demo.</div>
                        </div>
                        <!-- Step 2 -->
                        <div class="timeline-step-row">
                            <span class="timeline-step-badge">Phase 02</span>
                            <div class="timeline-step-text"><b>Concierge Menu Setup:</b> Supply your digital catalog; we structure and design categories in <b>24 hours</b>.</div>
                        </div>
                        <!-- Step 3 -->
                        <div class="timeline-step-row">
                            <span class="timeline-step-badge">Phase 03</span>
                            <div class="timeline-step-text"><b>Printed QR standees Dispatch:</b> Receive your custom mahogany/acrylic table tents at your venue address.</div>
                        </div>
                    </div>
                    
                    <div class="contact-grid">
                        <div class="contact-label">Support Hotlines:</div>
                        <div class="contact-val">+91 7387340003</div>
                        <div class="contact-label">General Support:</div>
                        <div class="contact-val" style="color: #1a1c1c;">support@dinewaves.com</div>
                        <div class="contact-label">Official Portal:</div>
                        <div class="contact-val">www.dinewaves.com</div>
                    </div>
                </div>
                
                <!-- Right Card (Amber Highlight Offer) -->
                <div class="onboard-right-card">
                    <div>
                        <h4 class="incentive-title">Exclusive Onboarding Incentive</h4>
                        <p class="incentive-body">
                            Establish your <b>DineWaves Pro Plan</b> account this month to activate our <b>full concierge menu setup service</b> absolutely free of charge. <br><br>
                            Additionally, our support concierge will manufacture, print, and ship your first batch of custom, brand-coordinated <b>table-tent stands entirely for free</b> (made with rustic Mahogany wood bases or luxury acrylic shields). <br><br>
                            Start optimizing dining-room workflows, cutting print costs, and compiling high-value guest cohorts today.
                        </p>
                    </div>
                    
                    <div style="font-family: 'DM Sans', sans-serif; font-size: 10.5px; font-weight: 700; color: #851c00; text-transform: uppercase; letter-spacing: 1px; text-align: right; margin-top: 4mm;">
                        Accelerating Hospitality Speed
                    </div>
                </div>
            </div>
        </div>
        
        <div class="slide-footer">
            <div class="footer-left">Section 07: Launch Protocol &amp; Support Contacts</div>
            <div class="footer-center">DineWaves SaaS Pitch Deck</div>
            <div class="footer-right">Slide 8 of 8</div>
        </div>
    </div>

</body>
</html>
"""
    with open(HTML_FILE, "w", encoding="utf-8") as f:
        f.write(html_content)
    print(f"✓ Premium Slide Deck HTML written: {HTML_FILE}")

def compile_pdf_via_chrome():
    """Triggers headless Google Chrome to compile HTML into a professional PDF"""
    chrome_path = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    
    # Executing standard headless Chrome print command with perfect print options
    cmd = [
        chrome_path,
        "--headless",
        "--disable-gpu",
        "--no-sandbox",
        "--print-to-pdf-no-header",  # Essential: removes default file:// and date watermark margins
        f"--print-to-pdf={PDF_FILE}",
        f"file://{HTML_FILE}"
    ]
    
    print(f"Executing: {' '.join(cmd)}")
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    if result.returncode == 0:
        print(f"✓ World-Class Slide Deck compiled successfully: {PDF_FILE}")
        print(f"✓ File size: {os.path.getsize(PDF_FILE) / 1024:.1f} KB")
    else:
        print("✗ Headless Chrome PDF compilation failed!")
        print(result.stderr)
        raise RuntimeError(result.stderr)

if __name__ == "__main__":
    build_pitch_deck_html()
    compile_pdf_via_chrome()
