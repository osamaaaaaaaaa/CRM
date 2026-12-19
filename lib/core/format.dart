import 'package:intl/intl.dart';

/// How money and dates read, in one place, the same shapes the web app prints.
///
/// Money has one shape in the whole product: thousands separators, always two decimals, and
/// the currency written once after the number. Dates read in Arabic with the month spelled
/// out, in Cairo's own time.
const String egp = 'ج.م.';

final NumberFormat _money = NumberFormat('#,##0.00', 'en_US');
final NumberFormat _percent = NumberFormat('#,##0.##', 'en_US');

String formatMoney(num? amountMinor) {
  final minor = amountMinor == null || amountMinor.isNaN ? 0 : amountMinor;
  return '${_money.format(minor / 100)} $egp';
}

/// The same money with no decimals, for tiles where the piastres only add noise.
String formatMoneyShort(num? amountMinor) {
  final minor = amountMinor == null || amountMinor.isNaN ? 0 : amountMinor;
  return '${NumberFormat('#,##0', 'en_US').format(minor / 100)} $egp';
}

/// A share of a hundred as a percentage: 2.5 → `2.5٪`, so it cannot be read as an amount.
String formatPercent(num? value) {
  if (value == null || value.isNaN) return '—';
  return '${_percent.format(value)}٪';
}

/// Egypt keeps daylight saving from the last Friday of April to the last Friday of October.
/// The app cannot ask the device for a named zone, so the rule is written here once.
DateTime _lastWeekdayOfMonth(int year, int month, int weekday) {
  final firstOfNext = month == 12 ? DateTime.utc(year + 1, 1, 1) : DateTime.utc(year, month + 1, 1);
  var day = firstOfNext.subtract(const Duration(days: 1));
  while (day.weekday != weekday) {
    day = day.subtract(const Duration(days: 1));
  }
  return day;
}

/// The wall-clock time in Cairo for an instant.
DateTime toCairo(DateTime instant) {
  final utc = instant.toUtc();
  final dstStart = _lastWeekdayOfMonth(utc.year, 4, DateTime.friday);
  final dstEnd = _lastWeekdayOfMonth(utc.year, 10, DateTime.friday);
  final inDst = !utc.isBefore(dstStart) && utc.isBefore(dstEnd);
  return utc.add(Duration(hours: inDst ? 3 : 2));
}

/// Cairo's current wall clock.
DateTime cairoNow() => toCairo(DateTime.now().toUtc());

/// `YYYY-MM-DD` in Cairo, the shape the database stores for a date column and the key a day
/// is grouped by.
String cairoDayKey(DateTime instant) {
  final c = toCairo(instant);
  final m = c.month.toString().padLeft(2, '0');
  final d = c.day.toString().padLeft(2, '0');
  return '${c.year}-$m-$d';
}

/// Today in Cairo as `YYYY-MM-DD`.
String todayInCairo() => cairoDayKey(DateTime.now().toUtc());

String _parse(Object? iso) {
  if (iso is! String || iso.isEmpty) return '';
  final parsed = DateTime.tryParse(iso);
  if (parsed == null) return '';
  return DateFormat('d MMMM y', 'ar_EG').format(toCairo(parsed));
}

String formatDate(Object? iso) {
  final out = _parse(iso);
  return out.isEmpty ? '—' : out;
}

String formatDateTime(Object? iso) {
  if (iso is! String || iso.isEmpty) return '—';
  final parsed = DateTime.tryParse(iso);
  if (parsed == null) return '—';
  return DateFormat('d MMMM y — h:mm a', 'ar_EG').format(toCairo(parsed));
}

String formatTime(Object? iso) {
  if (iso is! String || iso.isEmpty) return '—';
  final parsed = DateTime.tryParse(iso);
  if (parsed == null) return '—';
  return DateFormat('h:mm a', 'ar_EG').format(toCairo(parsed));
}

/// A short day label for a timeline: today, yesterday, or the date.
String formatDayLabel(Object? iso) {
  if (iso is! String || iso.isEmpty) return '—';
  final parsed = DateTime.tryParse(iso);
  if (parsed == null) return '—';
  final key = cairoDayKey(parsed);
  final today = todayInCairo();
  if (key == today) return 'اليوم';
  final yesterday = cairoDayKey(DateTime.now().toUtc().subtract(const Duration(days: 1)));
  if (key == yesterday) return 'أمس';
  return formatDate(iso);
}

bool isOverdue(Object? dueIso, [Object? completedIso]) {
  if (dueIso is! String || dueIso.isEmpty) return false;
  if (completedIso is String && completedIso.isNotEmpty) return false;
  final due = DateTime.tryParse(dueIso);
  if (due == null) return false;
  return due.isBefore(DateTime.now().toUtc());
}

bool isTodayCairo(Object? iso) {
  if (iso is! String || iso.isEmpty) return false;
  final parsed = DateTime.tryParse(iso);
  if (parsed == null) return false;
  return cairoDayKey(parsed) == todayInCairo();
}

/// Digits only, with the country code when the number is a local Egyptian one, which is what
/// `wa.me` needs to open the right chat.
String? whatsappDigits(String? phone) {
  if (phone == null) return null;
  var digits = phone.replaceAll(RegExp('[^0-9]'), '');
  if (digits.isEmpty) return null;
  if (digits.startsWith('00')) digits = digits.substring(2);
  if (digits.startsWith('0')) digits = '20${digits.substring(1)}';
  if (digits.length < 8) return null;
  return digits;
}

String? whatsappUrl(String? phone) {
  final digits = whatsappDigits(phone);
  return digits == null ? null : 'https://wa.me/$digits';
}

String? telUrl(String? phone) {
  if (phone == null) return null;
  final digits = phone.replaceAll(RegExp('[^0-9+]'), '');
  return digits.isEmpty ? null : 'tel:$digits';
}

/// `1,234` with thousands separators, for counts that are read at a glance.
String formatCount(num? value) => NumberFormat('#,##0', 'en_US').format(value ?? 0);

/// What a text field holds for a money amount, from minor units.
String moneyInput(num? amountMinor) {
  if (amountMinor == null || amountMinor == 0) return '';
  final value = amountMinor / 100;
  return value == value.roundToDouble()
      ? value.toStringAsFixed(0)
      : value.toStringAsFixed(2);
}

/// A typed amount in pounds, to minor units. Null when the text is not a number.
int? parseMoney(String text) {
  final trimmed = text.trim().replaceAll(',', '');
  if (trimmed.isEmpty) return null;
  final parsed = double.tryParse(trimmed);
  if (parsed == null || parsed < 0) return null;
  return (parsed * 100).round();
}

/// `YYYY-MM-DD` from a date, which is what the date columns take.
String dateKey(DateTime date) =>
    '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';

DateTime? parseDateKey(String? key) {
  if (key == null || key.isEmpty) return null;
  final parts = key.split('-');
  if (parts.length != 3) return null;
  return DateTime(int.tryParse(parts[0]) ?? 0, int.tryParse(parts[1]) ?? 1, int.tryParse(parts[2]) ?? 1);
}
