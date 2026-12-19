/// Invoice and quotation arithmetic, in integer piastres only.
///
/// The same rules live in the database triggers, so the editor's preview and the saved row can
/// never disagree:
///
///   line_total = round_half_up(unit_price_minor * quantity_milli / 1000)
///   subtotal   = sum(line_total)
///   discount   = min(discount, subtotal)
///   vat        = round_half_up((subtotal - discount) * vat_rate_bp / 10000)
///   total      = subtotal - discount + vat
library;

/// Egyptian standard VAT rate, in basis points: 14%.
const int defaultVatRateBp = 1400;

/// Quantity is stored in thousandths, so 1.5 units is 1500.
const int quantityScale = 1000;

int roundHalfUp(int numerator, int denominator) {
  if (denominator <= 0) return 0;
  return (numerator + denominator ~/ 2) ~/ denominator;
}

int lineTotalMinor(int unitPriceMinor, int quantityMilli) {
  final price = unitPriceMinor < 0 ? 0 : unitPriceMinor;
  final quantity = quantityMilli < 0 ? 0 : quantityMilli;
  return roundHalfUp(price * quantity, quantityScale);
}

int vatMinorForBase(int baseMinor, int rateBp) {
  final base = baseMinor < 0 ? 0 : baseMinor;
  final rate = rateBp < 0 ? 0 : rateBp;
  return roundHalfUp(base * rate, 10000);
}

class DocumentTotals {
  const DocumentTotals({
    required this.subtotalMinor,
    required this.discountMinor,
    required this.vatMinor,
    required this.totalMinor,
  });

  final int subtotalMinor;
  final int discountMinor;
  final int vatMinor;
  final int totalMinor;
}

DocumentTotals computeDocumentTotals(
  List<({int quantityMilli, int unitPriceMinor})> lines,
  int discountMinor,
  int rateBp,
) {
  var subtotal = 0;
  for (final line in lines) {
    subtotal += lineTotalMinor(line.unitPriceMinor, line.quantityMilli);
  }
  final discount = discountMinor.clamp(0, subtotal);
  final base = subtotal - discount;
  final vat = vatMinorForBase(base, rateBp);
  return DocumentTotals(
    subtotalMinor: subtotal,
    discountMinor: discount,
    vatMinor: vat,
    totalMinor: base + vat,
  );
}

/// Arabic-Indic digits, because that is what an Egyptian keyboard produces.
String normalizeDigits(String value) => value
    .replaceAllMapped(RegExp('[\u0660-\u0669]'),
        (match) => (match.group(0)!.codeUnitAt(0) - 0x0660).toString())
    .replaceAllMapped(RegExp('[\u06f0-\u06f9]'),
        (match) => (match.group(0)!.codeUnitAt(0) - 0x06f0).toString());

/// "1.5" or "1,5" or "١٫٥" → 1500. Anything else, or zero, → null.
int? parseQuantityMilli(String value) {
  final cleaned = normalizeDigits(value)
      .replaceAll('\u066b', '.')
      .replaceAll(',', '.')
      .trim();
  if (cleaned.isEmpty) return null;
  if (!RegExp(r'^\d+(\.\d{1,3})?$').hasMatch(cleaned)) return null;
  final parts = cleaned.split('.');
  final whole = int.tryParse(parts[0]) ?? 0;
  final fraction = parts.length > 1 ? parts[1].padRight(3, '0') : '000';
  final milli = whole * quantityScale + (int.tryParse(fraction) ?? 0);
  return milli <= 0 ? null : milli;
}

/// 1500 → "1.5", 1000 → "1". Used to fill the editor's quantity field.
String quantityMilliToInput(int quantityMilli) {
  final safe = quantityMilli < 0 ? 0 : quantityMilli;
  final whole = safe ~/ quantityScale;
  final fraction = safe % quantityScale;
  if (fraction == 0) return '$whole';
  return '$whole.${fraction.toString().padLeft(3, '0').replaceAll(RegExp(r'0+$'), '')}';
}
