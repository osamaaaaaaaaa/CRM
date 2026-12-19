import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/strings.dart';
import '../core/theme.dart';

/// A four point line under a number: the shape of the last four weeks, nothing more.
class Sparkline extends StatelessWidget {
  const Sparkline({super.key, required this.points, required this.color, this.height = 30});

  final List<int> points;
  final Color color;
  final double height;

  @override
  Widget build(BuildContext context) {
    final values = points.isEmpty ? const [0, 0, 0, 0] : points;
    final flat = values.every((v) => v == 0);
    if (flat) {
      return SizedBox(
        height: height,
        child: Align(
          alignment: AlignmentDirectional.centerStart,
          child: Text(ArOverview.trendNeedsData, style: Txt.small.copyWith(fontSize: 10)),
        ),
      );
    }
    return SizedBox(
      height: height,
      width: double.infinity,
      child: CustomPaint(painter: _SparkPainter(values, color)),
    );
  }
}

class _SparkPainter extends CustomPainter {
  _SparkPainter(this.values, this.color);

  final List<int> values;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    if (values.isEmpty) return;
    final maxValue = values.reduce(math.max).toDouble();
    final minValue = values.reduce(math.min).toDouble();
    final span = math.max(maxValue - minValue, 1);
    final dx = values.length == 1 ? size.width : size.width / (values.length - 1);
    final path = Path();
    for (var i = 0; i < values.length; i++) {
      final x = dx * i;
      final y = size.height - ((values[i] - minValue) / span) * (size.height - 6) - 3;
      if (i == 0) {
        path.moveTo(x, y);
      } else {
        path.lineTo(x, y);
      }
    }
    final fill = Path.from(path)
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();
    canvas.drawPath(fill, Paint()..color = color.withValues(alpha: 0.12));
    canvas.drawPath(
      path,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_SparkPainter old) => old.values != values || old.color != color;
}

/// The lead funnel as a ring, with the five words beside it. The ring is the share of the
/// whole; the legend carries the numbers, because a phone cannot fit labels on an arc.
class DonutChart extends StatelessWidget {
  const DonutChart({super.key, required this.segments, this.size = 132});

  final List<DonutSegment> segments;
  final double size;

  @override
  Widget build(BuildContext context) {
    final total = segments.fold<int>(0, (sum, s) => sum + s.count);
    return Row(
      children: [
        SizedBox(
          width: size,
          height: size,
          child: CustomPaint(
            painter: _DonutPainter(segments, total),
            child: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(formatCount(total), style: Txt.money.copyWith(fontSize: 20)),
                  Text(ArLeads.totalLabel, style: Txt.small.copyWith(fontSize: 10)),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final segment in segments)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Row(
                    children: [
                      Container(
                        width: 9,
                        height: 9,
                        decoration: BoxDecoration(color: segment.color, shape: BoxShape.circle),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          segment.label,
                          style: Txt.small.copyWith(color: Palette.inkSoft),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      Text(formatCount(segment.count), style: Txt.smallStrong.copyWith(color: Palette.ink)),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class DonutSegment {
  const DonutSegment({required this.label, required this.count, required this.color});

  final String label;
  final int count;
  final Color color;
}

class _DonutPainter extends CustomPainter {
  _DonutPainter(this.segments, this.total);

  final List<DonutSegment> segments;
  final int total;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Rect.fromLTWH(6, 6, size.width - 12, size.height - 12);
    final stroke = 16.0;
    final base = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..color = Palette.slateSoft;
    canvas.drawArc(rect, 0, math.pi * 2, false, base);
    if (total <= 0) return;
    var start = -math.pi / 2;
    for (final segment in segments) {
      if (segment.count <= 0) continue;
      final sweep = (segment.count / total) * math.pi * 2;
      canvas.drawArc(
        rect,
        start,
        sweep,
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..strokeCap = StrokeCap.butt
          ..color = segment.color,
      );
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(_DonutPainter old) => old.total != total || old.segments != segments;
}

/// One horizontal bar: a name, a count and the money behind it, scaled to the widest row.
class BarRow extends StatelessWidget {
  const BarRow({
    super.key,
    required this.label,
    required this.value,
    required this.maxValue,
    required this.color,
    this.trailing,
    this.onTap,
  });

  final String label;
  final int value;
  final int maxValue;
  final Color color;
  final String? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final ratio = maxValue <= 0 ? 0.0 : (value / maxValue).clamp(0.03, 1.0);
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(label, style: Txt.bodyStrong.copyWith(fontSize: 12.5), maxLines: 1, overflow: TextOverflow.ellipsis),
                ),
                if (trailing != null)
                  Text(trailing!, style: Txt.smallStrong.copyWith(color: Palette.ink)),
              ],
            ),
            const SizedBox(height: 4),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: ratio,
                minHeight: 7,
                backgroundColor: Palette.slateSoft,
                valueColor: AlwaysStoppedAnimation<Color>(color),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A row of equal-width vertical bars, for the daily movement under the reports.
class ColumnChart extends StatelessWidget {
  const ColumnChart({super.key, required this.values, required this.color, this.height = 92});

  final List<int> values;
  final Color color;
  final double height;

  @override
  Widget build(BuildContext context) {
    if (values.isEmpty || values.every((v) => v == 0)) {
      return SizedBox(
        height: height,
        child: Center(child: Text(ArReports.trendEmpty, style: Txt.small)),
      );
    }
    final maxValue = values.reduce(math.max);
    return SizedBox(
      height: height,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (final value in values)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 1.5),
                child: FractionallySizedBox(
                  heightFactor: maxValue == 0 ? 0.04 : math.max(value / maxValue, 0.04),
                  alignment: Alignment.bottomCenter,
                  child: Container(
                    decoration: BoxDecoration(
                      color: color.withValues(alpha: value == 0 ? 0.18 : 0.85),
                      borderRadius: const BorderRadius.vertical(top: Radius.circular(3)),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
