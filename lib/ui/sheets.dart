import 'package:flutter/material.dart';

import '../core/strings.dart';
import '../core/theme.dart';

/// Every action on a record opens a sheet from the bottom, never a page pushed sideways:
/// the record stays where the person left it, and one thumb can close what it opened.
Future<V?> showAppSheet<V>(
  BuildContext context, {
  required String title,
  String? subtitle,
  required WidgetBuilder builder,
  bool isScrollControlled = true,
  EdgeInsets padding = const EdgeInsets.fromLTRB(16, 4, 16, 16),
}) {
  return showModalBottomSheet<V>(
    context: context,
    isScrollControlled: isScrollControlled,
    useSafeArea: true,
    showDragHandle: false,
    builder: (sheetContext) {
      final media = MediaQuery.of(sheetContext);
      return Padding(
        padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: media.size.height * 0.9),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 8),
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Palette.border,
                    borderRadius: BorderRadius.circular(Radii.pill),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(title, style: Txt.h1.copyWith(fontSize: 17)),
                          if (subtitle != null) ...[
                            const SizedBox(height: 2),
                            Text(subtitle, style: Txt.small),
                          ],
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(sheetContext).pop(),
                      icon: const Icon(Icons.close_rounded, size: 20),
                      color: Palette.muted,
                      tooltip: ArCommon.close,
                      visualDensity: VisualDensity.compact,
                    ),
                  ],
                ),
              ),
              const Divider(height: 1, color: Palette.borderSoft),
              Flexible(
                child: SingleChildScrollView(
                  padding: padding.copyWith(bottom: padding.bottom + media.viewPadding.bottom),
                  child: Builder(builder: builder),
                ),
              ),
            ],
          ),
        ),
      );
    },
  );
}

/// A yes/no that names what it will do, and says so in the button when it cannot be undone.
Future<bool> confirmAction(
  BuildContext context, {
  required String title,
  required String message,
  String? confirmLabel,
  bool destructive = true,
}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      backgroundColor: Palette.card,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.card)),
      title: Text(title, style: Txt.h2),
      content: Text(message, style: Txt.body),
      actionsPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(dialogContext).pop(false),
          child: Text(ArCommon.cancel, style: Txt.button.copyWith(color: Palette.muted)),
        ),
        FilledButton(
          onPressed: () => Navigator.of(dialogContext).pop(true),
          style: FilledButton.styleFrom(
            backgroundColor: destructive ? Palette.rose : Palette.brand,
            minimumSize: const Size(96, 44),
          ),
          child: Text(confirmLabel ?? ArCommon.confirm),
        ),
      ],
    ),
  );
  return result ?? false;
}

/// The row of things a person can do with a record. It sits under the record's name and opens
/// a sheet, because a phone has no room for a toolbar.
class ActionRow extends StatelessWidget {
  const ActionRow({super.key, required this.actions});

  final List<ActionItem> actions;

  @override
  Widget build(BuildContext context) {
    if (actions.isEmpty) return const SizedBox.shrink();
    return SizedBox(
      height: 78,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 2),
        itemCount: actions.length,
        separatorBuilder: (_, __) => const SizedBox(width: 8),
        itemBuilder: (context, index) {
          final action = actions[index];
          return SizedBox(
            width: 76,
            child: InkWell(
              onTap: action.onTap,
              borderRadius: BorderRadius.circular(12),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 38,
                      height: 38,
                      decoration: BoxDecoration(
                        color: (action.color ?? Palette.brand).withValues(alpha: 0.10),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(action.icon, size: 19, color: action.color ?? Palette.brand),
                    ),
                    const SizedBox(height: 4),
                    Flexible(
                      child: Text(
                        action.label,
                        style: Txt.smallStrong.copyWith(fontSize: 10, color: Palette.inkSoft),
                        textAlign: TextAlign.center,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class ActionItem {
  const ActionItem({
    required this.label,
    required this.icon,
    required this.onTap,
    this.color,
  });

  final String label;
  final IconData icon;
  final VoidCallback? onTap;
  final Color? color;
}

/// A sheet's own save row: one wide button, with the cancel next to it when there is room.
class SheetActions extends StatelessWidget {
  const SheetActions({
    super.key,
    required this.onSubmit,
    this.submitLabel,
    this.onCancel,
    this.busy = false,
    this.destructive = false,
  });

  final VoidCallback? onSubmit;
  final String? submitLabel;
  final VoidCallback? onCancel;
  final bool busy;
  final bool destructive;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: Row(
        children: [
          if (onCancel != null) ...[
            Expanded(
              child: OutlinedButton(
                onPressed: busy ? null : onCancel,
                child: Text(ArCommon.cancel),
              ),
            ),
            const SizedBox(width: 10),
          ],
          Expanded(
            flex: 2,
            child: FilledButton(
              onPressed: busy ? null : onSubmit,
              style: FilledButton.styleFrom(
                backgroundColor: destructive ? Palette.rose : Palette.brand,
              ),
              child: busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : Text(submitLabel ?? ArCommon.save),
            ),
          ),
        ],
      ),
    );
  }
}
