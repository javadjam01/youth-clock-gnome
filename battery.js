// SPDX-License-Identifier: GPL-3.0-or-later

import Cairo from 'cairo';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

let cachedTnumAttrs = null;

function getTnumAttrs() {
    if (!cachedTnumAttrs) {
        cachedTnumAttrs = new Pango.AttrList();
        cachedTnumAttrs.insert(Pango.attr_font_features_new('tnum'));
    }
    return cachedTnumAttrs;
}

function roundedRect(cr, x, y, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    cr.newSubPath();
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, (3 * Math.PI) / 2);
    cr.closePath();
}

function drawTerminalNub(cr, x, y, w, h) {
    const r = Math.min(w, h / 2);
    cr.newSubPath();
    cr.moveTo(x, y);
    cr.lineTo(x + w - r, y);
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.lineTo(x + w, y + h - r);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.lineTo(x, y + h);
    cr.closePath();
}

function createTextLayout(cr, text, baseFontDesc, fontSizePx) {
    const layout = PangoCairo.create_layout(cr);
    const desc = baseFontDesc
        ? baseFontDesc.copy()
        : Pango.FontDescription.from_string('Adwaita Sans, Cantarell, sans-serif');
    desc.set_weight(Pango.Weight.BOLD);
    desc.set_absolute_size(fontSizePx * Pango.SCALE);
    layout.set_font_description(desc);

    layout.set_attributes(getTnumAttrs());

    layout.set_text(text, -1);
    return layout;
}

export function measureBatteryWidget(cr, text, templateText, baseFontDesc, mode) {
    if (mode === 'battery-icon') {
        return {
            width: 24,
            height: 12,
            bodyW: 20,
            bodyH: 11,
            nubGap: 1.5,
            nubW: 1.8,
            nubH: 4.8,
        };
    }

    const bodyH = 17;
    const fontSizePx = 10.5;
    const layout = createTextLayout(cr, templateText || text, baseFontDesc, fontSizePx);
    const [, refLogical] = layout.get_pixel_extents();

    layout.set_text(text, -1);
    const [, textLogical] = layout.get_pixel_extents();

    const padX = 5.5;
    const contentW = Math.max(refLogical.width, textLogical.width);
    const bodyW = Math.max(38, Math.ceil(contentW + padX * 2));
    const nubGap = 1.5;
    const nubW = 2;
    const nubH = 6.5;

    return {
        width: Math.ceil(bodyW + nubGap + nubW + 0.5),
        height: bodyH + 1,
        bodyW,
        bodyH,
        nubGap,
        nubW,
        nubH,
        fontSizePx,
    };
}

export function drawBattery(cr, metrics, text, ratio, fg, mode) {
    const clamped = Math.min(1, Math.max(0, ratio));
    const { bodyW, bodyH, nubGap, nubW, nubH } = metrics;
    const offsetY = (metrics.height - bodyH) / 2;
    const r = fg.r;
    const g = fg.g;
    const b = fg.b;

    if (mode === 'battery-icon') {
        const stroke = 1.25;
        const radius = 3.0;
        const x0 = stroke / 2;
        const y0 = offsetY + stroke / 2;
        const bw = bodyW - stroke;
        const bh = bodyH - stroke;

        cr.save();
        cr.setLineWidth(stroke);
        cr.setSourceRGBA(r, g, b, 0.72);
        roundedRect(cr, x0, y0, bw, bh, radius);
        cr.stroke();

        // Terminal nub
        const nubY = offsetY + (bodyH - nubH) / 2;
        cr.setSourceRGBA(r, g, b, 0.62);
        drawTerminalNub(cr, bodyW + nubGap - 0.3, nubY, nubW, nubH);
        cr.fill();

        // Inner fill
        const pad = 1.8;
        const innerX = pad;
        const innerY = offsetY + pad;
        const innerW = bodyW - pad * 2;
        const innerH = bodyH - pad * 2;
        if (clamped > 0) {
            const fillW = clamped >= 1 ? innerW : Math.max(1.5, innerW * clamped);
            cr.setSourceRGBA(r, g, b, 0.94);
            roundedRect(cr, innerX, innerY, Math.min(innerW, fillW), innerH, 1.4);
            cr.fill();
        }
        cr.restore();
        return;
    }

    // Filled capsule with split-contrast percentage text inside
    const radius = 4.6;
    const y0 = offsetY;
    const fillW = clamped <= 0
        ? 0
        : (clamped >= 1 ? bodyW : Math.max(1, bodyW * clamped));

    const layout = createTextLayout(cr, text, metrics.baseFontDesc ?? null, metrics.fontSizePx ?? 10.5);
    const [inkRect] = layout.get_pixel_extents();
    const textX = (bodyW - inkRect.width) / 2 - inkRect.x;
    const textY = y0 + (bodyH - inkRect.height) / 2 - inkRect.y;

    cr.save();
    cr.pushGroup();

    // Base translucent battery body
    cr.setSourceRGBA(r, g, b, 0.28);
    roundedRect(cr, 0, y0, bodyW, bodyH, radius);
    cr.fill();

    // Subtle crisp outline so the empty side stays defined on OLED black
    cr.setLineWidth(0.75);
    cr.setSourceRGBA(r, g, b, 0.18);
    roundedRect(cr, 0.375, y0 + 0.375, bodyW - 0.75, bodyH - 0.75, radius - 0.35);
    cr.stroke();

    // Terminal nub
    const nubY = y0 + (bodyH - nubH) / 2;
    cr.setSourceRGBA(r, g, b, 0.45);
    drawTerminalNub(cr, bodyW + nubGap, nubY, nubW, nubH);
    cr.fill();

    // Clip to outer rounded body for fill and text passes
    cr.save();
    roundedRect(cr, 0, y0, bodyW, bodyH, radius);
    cr.clip();

    if (fillW > 0) {
        cr.setSourceRGBA(r, g, b, 0.94);
        cr.rectangle(0, y0, fillW, bodyH);
        cr.fill();
    }

    // Text over unfilled right region
    if (fillW < bodyW) {
        cr.save();
        cr.rectangle(fillW, y0, bodyW - fillW, bodyH);
        cr.clip();
        cr.setSourceRGBA(r, g, b, 0.96);
        cr.moveTo(textX, textY);
        PangoCairo.show_layout(cr, layout);
        cr.restore();
    }

    // Text knocked out transparently through the filled left region
    if (fillW > 0) {
        cr.save();
        cr.rectangle(0, y0, fillW, bodyH);
        cr.clip();
        cr.setOperator(Cairo.Operator.DEST_OUT);
        cr.setSourceRGBA(0, 0, 0, 1);
        cr.moveTo(textX, textY);
        PangoCairo.show_layout(cr, layout);
        cr.restore();
    }

    cr.restore();
    cr.popGroupToSource();
    cr.paint();
    cr.restore();
}
