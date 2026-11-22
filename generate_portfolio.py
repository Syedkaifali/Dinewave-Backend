#!/usr/bin/env python3
"""
DineWaves Portfolio PDF Generator
Generates a professional PDF portfolio showcasing all features and pricing
"""

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    PageBreak, Image, KeepTogether
)
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.pdfgen import canvas
from datetime import datetime
import os

# Page dimensions
PAGE_WIDTH, PAGE_HEIGHT = A4

# Brand colors
PRIMARY_COLOR = colors.HexColor('#1a3dbb')
SECONDARY_COLOR = colors.HexColor('#7c3aed')
ACCENT_COLOR = colors.HexColor('#10b981')
DARK_COLOR = colors.HexColor('#1e293b')
LIGHT_BG = colors.HexColor('#f8fafc')

class NumberedCanvas(canvas.Canvas):
    """Custom canvas for page numbers and headers"""
    def __init__(self, *args, **kwargs):
        canvas.Canvas.__init__(self, *args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_number(num_pages)
            canvas.Canvas.showPage(self)
        canvas.Canvas.save(self)

    def draw_page_number(self, page_count):
        page_num = len(self._saved_page_states)
        if page_num > 1:  # Skip page number on cover
            self.setFont("Helvetica", 9)
            self.setFillColor(colors.grey)
            self.drawRightString(PAGE_WIDTH - 0.75*inch, 0.5*inch, 
                                f"Page {page_num} of {page_count}")
            # Add footer line
            self.setStrokeColor(colors.lightgrey)
            self.setLineWidth(0.5)
            self.line(0.75*inch, 0.7*inch, PAGE_WIDTH - 0.75*inch, 0.7*inch)

def create_styles():
    """Create custom paragraph styles"""
    styles = getSampleStyleSheet()
    
    # Cover title
    styles.add(ParagraphStyle(
        name='CoverTitle',
        parent=styles['Heading1'],
        fontSize=42,
        textColor=PRIMARY_COLOR,
        spaceAfter=12,
        alignment=TA_CENTER,
        fontName='Helvetica-Bold'
    ))
    
    # Cover subtitle
    styles.add(ParagraphStyle(
        name='CoverSubtitle',
        parent=styles['Normal'],
        fontSize=18,
        textColor=DARK_COLOR,
        spaceAfter=30,
        alignment=TA_CENTER,
        fontName='Helvetica'
    ))
    
    # Section heading
    styles.add(ParagraphStyle(
        name='SectionHeading',
        parent=styles['Heading1'],
        fontSize=24,
        textColor=PRIMARY_COLOR,
        spaceAfter=20,
        spaceBefore=10,
        fontName='Helvetica-Bold',
        borderWidth=0,
        borderColor=PRIMARY_COLOR,
        borderPadding=10
    ))
    
    # Subsection heading
    styles.add(ParagraphStyle(
        name='SubHeading',
        parent=styles['Heading2'],
        fontSize=16,
        textColor=SECONDARY_COLOR,
        spaceAfter=12,
        spaceBefore=8,
        fontName='Helvetica-Bold'
    ))
    
    # Feature item
    styles.add(ParagraphStyle(
        name='FeatureItem',
        parent=styles['Normal'],
        fontSize=11,
        textColor=DARK_COLOR,
        spaceAfter=8,
        leftIndent=20,
        fontName='Helvetica'
    ))
    
    # Highlight box
    styles.add(ParagraphStyle(
        name='Highlight',
        parent=styles['Normal'],
        fontSize=12,
        textColor=colors.white,
        backColor=PRIMARY_COLOR,
        borderPadding=15,
        alignment=TA_CENTER,
        fontName='Helvetica-Bold'
    ))
    
    return styles

def add_cover_page(story, styles):
    """Add cover page"""
    story.append(Spacer(1, 2*inch))
    
    # Logo/Title
    story.append(Paragraph("DineWaves", styles['CoverTitle']))
    story.append(Spacer(1, 0.3*inch))
    
    # Subtitle
    story.append(Paragraph(
        "Complete Digital Menu Solution",
        styles['CoverSubtitle']
    ))
    story.append(Spacer(1, 0.5*inch))
    
    # Feature highlights box
    highlight_data = [
        ['✓ 3 Menu Formats', '✓ Table Ordering'],
        ['✓ Payment Integration', '✓ Customer CRM'],
        ['✓ Multi-location Dashboard', '✓ Custom QR Codes'],
    ]
    
    highlight_table = Table(highlight_data, colWidths=[2.5*inch, 2.5*inch])
    highlight_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), LIGHT_BG),
        ('TEXTCOLOR', (0, 0), (-1, -1), PRIMARY_COLOR),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 12),
        ('TOPPADDING', (0, 0), (-1, -1), 15),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 15),
        ('GRID', (0, 0), (-1, -1), 1, colors.white),
        ('BOX', (0, 0), (-1, -1), 2, PRIMARY_COLOR),
    ]))
    story.append(highlight_table)
    
    story.append(Spacer(1, 1*inch))
    
    # Date and contact
    story.append(Paragraph(
        f"Generated: {datetime.now().strftime('%B %d, %Y')}",
        styles['Normal']
    ))
    story.append(Spacer(1, 0.2*inch))
    story.append(Paragraph(
        "Contact: +91 7387340003 | www.dinewaves.com",
        styles['Normal']
    ))
    
    story.append(PageBreak())

def add_executive_summary(story, styles):
    """Add executive summary"""
    story.append(Paragraph("Executive Summary", styles['SectionHeading']))
    story.append(Spacer(1, 0.2*inch))
    
    summary_text = """
    DineWaves is a comprehensive digital menu platform designed specifically for Indian restaurants.
    We offer three distinct menu formats (Digital, PDF, Image Gallery), integrated table ordering,
    payment processing, and customer relationship management - all in one unified platform.
    """
    story.append(Paragraph(summary_text, styles['Normal']))
    story.append(Spacer(1, 0.3*inch))
    
    # Key metrics
    story.append(Paragraph("Key Capabilities", styles['SubHeading']))
    
    metrics_data = [
        ['Menu Formats', '3 Types', 'Digital, PDF, Image Gallery'],
        ['Visual Themes', '10+', 'Customizable restaurant themes'],
        ['QR Code Styles', '4', 'Classic, Rounded, Dots, Squares'],
        ['Payment Methods', '2', 'Razorpay (India) + Stripe (International)'],
        ['Order Tracking', 'Real-time', 'Kitchen Display System integrated'],
        ['Customer Insights', 'Advanced', 'Visit tracking, spend analysis, segmentation'],
    ]
    
    metrics_table = Table(metrics_data, colWidths=[2*inch, 1.5*inch, 2.5*inch])
    metrics_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), PRIMARY_COLOR),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 11),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 12),
        ('TOPPADDING', (0, 0), (-1, -1), 12),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
    ]))
    story.append(metrics_table)
    
    story.append(PageBreak())

def add_pricing_section(story, styles):
    """Add pricing details"""
    story.append(Paragraph("Pricing Plans", styles['SectionHeading']))
    story.append(Spacer(1, 0.2*inch))
    
    # Standard Plan
    story.append(Paragraph("Standard Plan - ₹999/month", styles['SubHeading']))
    standard_features = [
        "✓ 1 Restaurant Location",
        "✓ Digital Menu (Single Format)",
        "✓ Basic QR Code (1 Style)",
        "✓ Menu Updates (Unlimited)",
        "✓ Basic Analytics",
        "✓ Email Support"
    ]
    for feature in standard_features:
        story.append(Paragraph(feature, styles['FeatureItem']))
    story.append(Spacer(1, 0.3*inch))
    
    # Pro Plan
    story.append(Paragraph("Pro Plan - ₹2,499/month (Most Popular)", styles['SubHeading']))
    pro_features = [
        "✓ 1 Restaurant Location",
        "✓ All 3 Menu Types (Digital, PDF, Image Gallery)",
        "✓ 10+ Visual Themes",
        "✓ Custom QR Codes (4 Styles, Colors, Logo)",
        "✓ Table Ordering System",
        "✓ Payment Integration (Razorpay + Stripe)",
        "✓ Customer CRM & Analytics",
        "✓ Kitchen Display System (KDS)",
        "✓ Custom Branding",
        "✓ Priority Support"
    ]
    for feature in pro_features:
        story.append(Paragraph(feature, styles['FeatureItem']))
    story.append(Spacer(1, 0.3*inch))
    
    # Premium Plan
    story.append(Paragraph("Premium Plan - ₹4,999/month", styles['SubHeading']))
    premium_features = [
        "✓ Unlimited Restaurants",
        "✓ All Pro Plan Features",
        "✓ Multi-location Dashboard",
        "✓ Advanced Team Management (RBAC)",
        "✓ Cross-location Analytics",
        "✓ Activity Logs & Audit Trail",
        "✓ White-label Options",
        "✓ API Access",
        "✓ Dedicated Account Manager",
        "✓ Priority 24/7 Support"
    ]
    for feature in premium_features:
        story.append(Paragraph(feature, styles['FeatureItem']))
    
    story.append(PageBreak())

def add_features_detail(story, styles):
    """Add detailed features breakdown"""
    story.append(Paragraph("Feature Details", styles['SectionHeading']))
    story.append(Spacer(1, 0.2*inch))
    
    # Menu Formats
    story.append(Paragraph("1. Menu Formats (3 Types)", styles['SubHeading']))
    menu_text = """
    <b>Digital Menu:</b> Interactive, searchable menu with categories, items, prices, and images.
    Supports 10+ visual themes including Classic, Dark, Minimal, Rustic, Modern Dark, Vintage Sage,
    Premium Card, Luxury Cream, White Glass, and Sunset Blush.<br/><br/>
    
    <b>PDF Menu:</b> Upload your existing PDF menu for instant digital access. Perfect for
    restaurants with professionally designed menus.<br/><br/>
    
    <b>Image Gallery:</b> Upload menu photos with 6 transition effects (Slide, Fade, Cube,
    Coverflow, Flip, Creative). Ideal for restaurants with visual menu boards.
    """
    story.append(Paragraph(menu_text, styles['Normal']))
    story.append(Spacer(1, 0.3*inch))
    
    # Table Ordering
    story.append(Paragraph("2. Table Ordering System", styles['SubHeading']))
    ordering_text = """
    Complete table ordering workflow with real-time status tracking:<br/>
    • <b>Order Placement:</b> Customers scan QR, browse menu, place orders<br/>
    • <b>Kitchen Display:</b> Orders appear on KDS with status (Pending → Preparing → Ready → Served)<br/>
    • <b>Email Notifications:</b> Automatic order confirmations sent to customers<br/>
    • <b>Order History:</b> Complete order tracking with analytics and insights<br/>
    • <b>Payment Integration:</b> Optional payment collection before order confirmation
    """
    story.append(Paragraph(ordering_text, styles['Normal']))
    story.append(Spacer(1, 0.3*inch))
    
    # Payment Integration
    story.append(Paragraph("3. Payment Integration", styles['SubHeading']))
    payment_text = """
    Dual payment gateway support for maximum flexibility:<br/>
    • <b>Razorpay (India):</b> UPI, Cards, Net Banking, Wallets<br/>
    • <b>Stripe (International):</b> Credit/Debit cards, Apple Pay, Google Pay<br/>
    • <b>Invoice Generation:</b> Automatic PDF invoices with GST details<br/>
    • <b>Email Receipts:</b> Instant payment confirmations to customers
    """
    story.append(Paragraph(payment_text, styles['Normal']))
    story.append(Spacer(1, 0.3*inch))
    
    # Customer CRM
    story.append(Paragraph("4. Customer CRM & Analytics", styles['SubHeading']))
    crm_text = """
    Advanced customer relationship management with segmentation:<br/>
    • <b>Visit Tracking:</b> Monitor customer visit frequency and patterns<br/>
    • <b>Spend Analysis:</b> Track total spend per customer<br/>
    • <b>Segmentation:</b> Automatic categorization (VIP, Regular, New, Inactive)<br/>
    • <b>Period Analysis:</b> View metrics for Last 7 days, 30 days, 90 days, or All time<br/>
    • <b>Filtering & Sorting:</b> Advanced filters for targeted customer insights
    """
    story.append(Paragraph(crm_text, styles['Normal']))
    
    story.append(PageBreak())
    
    # QR Codes
    story.append(Paragraph("5. Custom QR Codes", styles['SubHeading']))
    qr_text = """
    Professional QR code customization (Pro & Premium plans):<br/>
    • <b>4 Styles:</b> Classic, Rounded, Dots, Squares<br/>
    • <b>Color Options:</b> 8 preset colors or custom hex codes<br/>
    • <b>Logo Integration:</b> Add restaurant logo to QR code center<br/>
    • <b>High Resolution:</b> Print-ready quality for table tents and posters
    """
    story.append(Paragraph(qr_text, styles['Normal']))
    story.append(Spacer(1, 0.3*inch))
    
    # Multi-location
    story.append(Paragraph("6. Multi-location Dashboard (Premium)", styles['SubHeading']))
    multi_text = """
    Enterprise-grade multi-restaurant management:<br/>
    • <b>Centralized Dashboard:</b> View all restaurants from single interface<br/>
    • <b>Cross-location Analytics:</b> Compare performance across locations<br/>
    • <b>Team Management:</b> Role-based access control (Owner, Manager, Staff)<br/>
    • <b>Activity Logs:</b> Complete audit trail of all actions<br/>
    • <b>Bulk Operations:</b> Update multiple restaurants simultaneously
    """
    story.append(Paragraph(multi_text, styles['Normal']))
    
    story.append(PageBreak())

def add_roi_section(story, styles):
    """Add ROI and benefits"""
    story.append(Paragraph("Return on Investment", styles['SectionHeading']))
    story.append(Spacer(1, 0.2*inch))
    
    roi_text = """
    DineWaves delivers measurable value through cost savings and revenue growth:
    """
    story.append(Paragraph(roi_text, styles['Normal']))
    story.append(Spacer(1, 0.2*inch))
    
    # Cost savings table
    savings_data = [
        ['Cost Category', 'Traditional', 'DineWaves', 'Annual Savings'],
        ['Menu Printing', '₹5,000/month', '₹0', '₹60,000'],
        ['Menu Updates', '₹3,000/update', '₹0', '₹36,000+'],
        ['Order Taking Staff', '2 staff @ ₹15k', 'Automated', '₹360,000'],
        ['Payment Processing', '2-3% fees', '1.5-2% fees', '₹50,000+'],
        ['Customer Data', 'Manual/None', 'Automated CRM', 'Priceless'],
        ['TOTAL SAVINGS', '', '', '₹500,000+/year'],
    ]
    
    savings_table = Table(savings_data, colWidths=[2*inch, 1.5*inch, 1.5*inch, 1.5*inch])
    savings_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), PRIMARY_COLOR),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 10),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('ROWBACKGROUNDS', (0, 1), (-1, -2), [colors.white, LIGHT_BG]),
        ('BACKGROUND', (0, -1), (-1, -1), ACCENT_COLOR),
        ('TEXTCOLOR', (0, -1), (-1, -1), colors.white),
        ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
    ]))
    story.append(savings_table)
    
    story.append(Spacer(1, 0.4*inch))
    
    # Revenue benefits
    story.append(Paragraph("Revenue Growth Opportunities", styles['SubHeading']))
    revenue_benefits = [
        "• <b>Faster Table Turnover:</b> Digital ordering reduces wait times by 30-40%",
        "• <b>Upselling:</b> Visual menu with images increases average order value by 20%",
        "• <b>Customer Retention:</b> CRM insights enable targeted promotions and loyalty programs",
        "• <b>Reduced Errors:</b> Digital orders eliminate miscommunication and wrong orders",
        "• <b>Data-Driven Decisions:</b> Analytics reveal best-selling items and peak hours"
    ]
    for benefit in revenue_benefits:
        story.append(Paragraph(benefit, styles['Normal']))
        story.append(Spacer(1, 0.1*inch))
    
    story.append(PageBreak())

def add_competitive_comparison(story, styles):
    """Add competitive comparison"""
    story.append(Paragraph("Competitive Comparison", styles['SectionHeading']))
    story.append(Spacer(1, 0.2*inch))
    
    comparison_data = [
        ['Feature', 'DineWaves Pro', 'Competitor A', 'Competitor B'],
        ['Monthly Cost', '₹2,499', '₹3,999', '₹4,500'],
        ['Menu Formats', '3 Types', '1 Type', '2 Types'],
        ['Table Ordering', '✓ Included', '✗ Add-on', '✓ Included'],
        ['Payment Integration', '✓ Dual Gateway', '✓ Single', '✗ Not Available'],
        ['Customer CRM', '✓ Advanced', '✓ Basic', '✗ Not Available'],
        ['QR Customization', '✓ 4 Styles', '✓ 2 Styles', '✓ 1 Style'],
        ['Visual Themes', '10+', '5', '3'],
        ['Kitchen Display', '✓ Included', '✗ Add-on', '✗ Add-on'],
        ['Support', 'Priority', 'Email Only', 'Email Only'],
        ['Setup Time', '< 24 hours', '2-3 days', '3-5 days'],
    ]
    
    comp_table = Table(comparison_data, colWidths=[2*inch, 1.5*inch, 1.5*inch, 1.5*inch])
    comp_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), PRIMARY_COLOR),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (0, -1), 'LEFT'),
        ('ALIGN', (1, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 10),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
        ('BACKGROUND', (1, 0), (1, -1), colors.HexColor('#e8f5e9')),
    ]))
    story.append(comp_table)
    
    story.append(Spacer(1, 0.3*inch))
    
    story.append(Paragraph("Why Choose DineWaves?", styles['SubHeading']))
    why_choose = [
        "• <b>Best Value:</b> More features at lower cost than competitors",
        "• <b>India-Focused:</b> Built specifically for Indian restaurants with local payment gateways",
        "• <b>Complete Solution:</b> Everything you need in one platform - no add-ons required",
        "• <b>Fast Setup:</b> Go live in under 24 hours with our concierge onboarding",
        "• <b>Proven Results:</b> Trusted by restaurants across India with 4.9/5 rating"
    ]
    for point in why_choose:
        story.append(Paragraph(point, styles['Normal']))
        story.append(Spacer(1, 0.1*inch))
    
    story.append(PageBreak())

def add_contact_page(story, styles):
    """Add contact and next steps"""
    story.append(Paragraph("Get Started Today", styles['SectionHeading']))
    story.append(Spacer(1, 0.3*inch))
    
    # Contact info box
    contact_data = [
        ['Contact Information'],
        ['Phone: +91 7387340003'],
        ['WhatsApp: +91 7387340003'],
        ['Email: support@dinewaves.com'],
        ['Website: www.dinewaves.com'],
    ]
    
    contact_table = Table(contact_data, colWidths=[6*inch])
    contact_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), PRIMARY_COLOR),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 14),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 12),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 15),
        ('TOPPADDING', (0, 0), (-1, -1), 15),
        ('GRID', (0, 0), (-1, -1), 1, colors.white),
        ('BOX', (0, 0), (-1, -1), 2, PRIMARY_COLOR),
        ('BACKGROUND', (0, 1), (-1, -1), LIGHT_BG),
    ]))
    story.append(contact_table)
    
    story.append(Spacer(1, 0.5*inch))
    
    # Next steps
    story.append(Paragraph("Next Steps", styles['SubHeading']))
    steps = [
        "1. <b>Schedule a Demo:</b> Contact us for a personalized walkthrough",
        "2. <b>Choose Your Plan:</b> Select Standard, Pro, or Premium based on your needs",
        "3. <b>Quick Setup:</b> Our team will have you live in under 24 hours",
        "4. <b>Training:</b> We'll train your staff on using the platform",
        "5. <b>Go Live:</b> Start accepting digital orders and tracking customers"
    ]
    for step in steps:
        story.append(Paragraph(step, styles['Normal']))
        story.append(Spacer(1, 0.15*inch))
    
    story.append(Spacer(1, 0.5*inch))
    
    # Special offer
    offer_text = """
    <b>Limited Time Offer:</b> Sign up this month and get 20% off your first 3 months
    on any plan. Plus, free QR code table tents for Pro and Premium plans!
    """
    story.append(Paragraph(offer_text, styles['Highlight']))
    
    story.append(Spacer(1, 0.5*inch))
    
    # Footer
    footer_text = """
    <i>DineWaves - Transforming Indian Restaurants with Digital Innovation</i><br/>
    © 2026 DineWaves. All rights reserved.
    """
    story.append(Paragraph(footer_text, styles['Normal']))

def generate_portfolio():
    """Main function to generate the PDF"""
    filename = "DINEWAVES_PORTFOLIO.pdf"
    
    # Create document
    doc = SimpleDocTemplate(
        filename,
        pagesize=A4,
        rightMargin=0.75*inch,
        leftMargin=0.75*inch,
        topMargin=0.75*inch,
        bottomMargin=1*inch,
    )
    
    # Create styles
    styles = create_styles()
    
    # Build story
    story = []
    
    # Add all sections
    add_cover_page(story, styles)
    add_executive_summary(story, styles)
    add_pricing_section(story, styles)
    add_features_detail(story, styles)
    add_roi_section(story, styles)
    add_competitive_comparison(story, styles)
    add_contact_page(story, styles)
    
    # Build PDF with custom canvas
    doc.build(story, canvasmaker=NumberedCanvas)
    
    print(f"✓ Portfolio generated successfully: {filename}")
    print(f"✓ File size: {os.path.getsize(filename) / 1024:.1f} KB")
    print(f"✓ Ready to share with stakeholders!")

if __name__ == "__main__":
    generate_portfolio()
