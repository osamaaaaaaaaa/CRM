import 'package:flutter/material.dart';

import '../core/strings.dart';
import '../core/theme.dart';

/// The card every block on every screen sits in: white, one hairline border, a soft shadow.
class AppCard extends StatelessWidget {
  const AppCard({
    super.key,
    required this.child,
    this.padding = Insets.card,
    this.onTap,
    this.accent,
    this.margin,
  });

  final Widget child;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  final Color? accent;
  final EdgeInsets? margin;

  @override
  Widget build(BuildContext context) {
    final body = Container(
      margin: margin,
      decoration: BoxDecoration(
        color: Palette.card,
        borderRadius: BorderRadius.circular(Radii.card),
        border: Border.all(color: Palette.border),
        boxShadow: const [
          BoxShadow(color: Color(0x0A0F172A), blurRadius: 10, offset: Offset(0, 2)),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (accent != null) Container(height: 3, color: accent),
          Padding(padding: padding, child: child),
        ],
      ),
    );
    if (onTap == null) return body;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(Radii.card),
      child: body,
    );
  }
}

/// One number with its name and a line of context, which is what a dashboard is made of.
class StatTile extends StatelessWidget {
  const StatTile({
    super.key,
    required this.label,
    required this.value,
    this.hint,
    this.accent,
    this.onTap,
    this.trailing,
  });

  final String label;
  final String value;
  final String? hint;
  final Color? accent;
  final VoidCallback? onTap;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      onTap: onTap,
      accent: accent,
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(child: Text(label, style: Txt.tileLabel)),
              if (trailing != null) trailing!,
            ],
          ),
          const SizedBox(height: 6),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: AlignmentDirectional.centerStart,
            child: Text(
              value,
              style: Txt.money.copyWith(color: accent == null ? Palette.ink : Palette.ink),
              maxLines: 1,
            ),
          ),
          if (hint != null) ...[
            const SizedBox(height: 3),
            Text(hint!, style: Txt.small, maxLines: 2),
          ],
        ],
      ),
    );
  }
}

/// A block's title, with the one link that belongs to it.
class SectionTitle extends StatelessWidget {
  const SectionTitle({super.key, required this.title, this.subtitle, this.actionLabel, this.onAction});

  final String title;
  final String? subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: Txt.h2),
                if (subtitle != null) Text(subtitle!, style: Txt.small),
              ],
            ),
          ),
          if (actionLabel != null && onAction != null)
            TextButton(
              onPressed: onAction,
              style: TextButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                minimumSize: const Size(44, 40),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: Text(actionLabel!, style: Txt.smallStrong.copyWith(color: Palette.brand)),
            ),
        ],
      ),
    );
  }
}

/// A label and its value, the shape a record's facts are read in.
class InfoRow extends StatelessWidget {
  const InfoRow({super.key, required this.label, required this.value, this.ltr = false, this.valueColor});

  final String label;
  final String value;
  final bool ltr;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 7),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 110, child: Text(label, style: Txt.small)),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              value,
              style: Txt.bodyStrong.copyWith(color: valueColor),
              textAlign: TextAlign.start,
              textDirection: ltr ? TextDirection.ltr : null,
            ),
          ),
        ],
      ),
    );
  }
}

/// A row in a list: a title, a second line, and whatever sits at the end.
class RecordRow extends StatelessWidget {
  const RecordRow({
    super.key,
    required this.title,
    this.subtitle,
    this.trailing,
    this.leading,
    this.onTap,
    this.titleTrailing,
    this.divider = true,
  });

  final String title;
  final String? subtitle;
  final Widget? trailing;
  final Widget? leading;
  final Widget? titleTrailing;
  final VoidCallback? onTap;
  final bool divider;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(10),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
            child: Row(
              children: [
                if (leading != null) ...[leading!, const SizedBox(width: 10)],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text(title, style: Txt.bodyStrong, maxLines: 1, overflow: TextOverflow.ellipsis)),
                          if (titleTrailing != null) titleTrailing!,
                        ],
                      ),
                      if (subtitle != null) ...[
                        const SizedBox(height: 2),
                        Text(subtitle!, style: Txt.small, maxLines: 1, overflow: TextOverflow.ellipsis),
                      ],
                    ],
                  ),
                ),
                if (trailing != null) ...[const SizedBox(width: 8), trailing!],
                if (onTap != null)
                  const Icon(Icons.chevron_left_rounded, size: 18, color: Palette.mutedSoft),
              ],
            ),
          ),
        ),
        if (divider) const Divider(height: 1, color: Palette.borderSoft),
      ],
    );
  }
}

/// A message where a list would be, inside the card that holds the list.
class InlineEmpty extends StatelessWidget {
  const InlineEmpty({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 22),
      child: Center(
        child: Text(message, style: Txt.small, textAlign: TextAlign.center),
      ),
    );
  }
}

/// The one line that says how much of a list is on screen, since a phone cannot show a pager.
class CountLine extends StatelessWidget {
  const CountLine({super.key, required this.shown, required this.total});

  final int shown;
  final int total;

  @override
  Widget build(BuildContext context) {
    final text = shown >= total
        ? fillTemplate(ArList.totalCount, {'count': total})
        : fillTemplate(ArList.previewNote, {'shown': shown, 'count': total});
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Text(text, style: Txt.small, textAlign: TextAlign.center),
    );
  }
}
