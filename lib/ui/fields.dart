import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/strings.dart';
import '../core/theme.dart';

/// A labelled field. The label sits above the box, which is what a phone form wants: the
/// keyboard covers the bottom, not the label.
class AppField extends StatelessWidget {
  const AppField({super.key, required this.label, required this.child, this.hint});

  final String label;
  final Widget child;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: Txt.smallStrong.copyWith(color: Palette.inkSoft)),
          const SizedBox(height: 5),
          child,
          if (hint != null) ...[
            const SizedBox(height: 4),
            Text(hint!, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ],
      ),
    );
  }
}

class AppTextField extends StatelessWidget {
  const AppTextField({
    super.key,
    required this.label,
    required this.controller,
    this.hint,
    this.keyboardType,
    this.ltr = false,
    this.maxLines = 1,
    this.validator,
    this.fieldKey,
    this.textInputAction,
    this.onChanged,
  });

  final String label;
  final TextEditingController controller;
  final String? hint;
  final TextInputType? keyboardType;
  final bool ltr;
  final int maxLines;
  final String? Function(String?)? validator;
  final Key? fieldKey;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onChanged;

  @override
  Widget build(BuildContext context) {
    return AppField(
      label: label,
      child: TextFormField(
        key: fieldKey,
        controller: controller,
        keyboardType: keyboardType,
        maxLines: maxLines,
        textDirection: ltr ? TextDirection.ltr : null,
        textInputAction: textInputAction,
        onChanged: onChanged,
        validator: validator,
        style: Txt.bodyStrong,
        decoration: InputDecoration(hintText: hint),
      ),
    );
  }
}

/// A field that opens the phone's own picker in a sheet. Every list in the product is short
/// enough to read, and a sheet of names is easier to hit than a dropdown menu.
class AppPicker<V> extends StatelessWidget {
  const AppPicker({
    super.key,
    required this.label,
    required this.value,
    required this.options,
    required this.onChanged,
    required this.labelOf,
    this.hint,
    this.allowClear = true,
    this.keyValue,
  });

  final String label;
  final V? value;
  final List<V> options;
  final ValueChanged<V?> onChanged;
  final String Function(V) labelOf;
  final String? hint;
  final bool allowClear;
  final Key? keyValue;

  @override
  Widget build(BuildContext context) {
    V? current;
    if (value != null) {
      for (final option in options) {
        if (option == value) {
          current = option;
          break;
        }
      }
    }
    return AppField(
      label: label,
      child: InkWell(
        key: keyValue,
        onTap: () async {
          final picked = await showAppPickerSheet<V>(
            context,
            title: label,
            options: options,
            labelOf: labelOf,
            allowClear: allowClear,
          );
          if (picked == null) return;
          onChanged(picked.cleared ? null : picked.value);
        },
        borderRadius: BorderRadius.circular(Radii.field),
        child: Container(
          height: 48,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          decoration: BoxDecoration(
            color: Palette.page,
            borderRadius: BorderRadius.circular(Radii.field),
            border: Border.all(color: Palette.border),
          ),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  current == null ? (hint ?? ArCommon.selectPlaceholder) : labelOf(current),
                  style: Txt.bodyStrong.copyWith(
                    color: current == null ? Palette.mutedSoft : Palette.ink,
                  ),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              const Icon(Icons.keyboard_arrow_down_rounded, size: 20, color: Palette.muted),
            ],
          ),
        ),
      ),
    );
  }
}

class Picked<V> {
  const Picked(this.value, {this.cleared = false});

  final V? value;
  final bool cleared;
}

Future<Picked<V>?> showAppPickerSheet<V>(
  BuildContext context, {
  required String title,
  required List<V> options,
  required String Function(V) labelOf,
  bool allowClear = true,
}) {
  return showModalBottomSheet<Picked<V>>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (sheetContext) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.6,
      minChildSize: 0.3,
      maxChildSize: 0.92,
      builder: (context, controller) => Column(
        children: [
          const SizedBox(height: 8),
          Container(
            width: 38,
            height: 4,
            decoration: BoxDecoration(
              color: Palette.border,
              borderRadius: BorderRadius.circular(Radii.pill),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
            child: Row(
              children: [
                Expanded(child: Text(title, style: Txt.h2)),
                IconButton(
                  onPressed: () => Navigator.of(sheetContext).pop(),
                  icon: const Icon(Icons.close_rounded, size: 20),
                  color: Palette.muted,
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: ListView.builder(
              controller: controller,
              padding: const EdgeInsets.only(bottom: 16),
              itemCount: options.length + (allowClear ? 1 : 0),
              itemBuilder: (context, index) {
                if (allowClear && index == 0) {
                  return ListTile(
                    title: Text(ArCommon.none, style: Txt.body),
                    onTap: () => Navigator.of(sheetContext).pop(const Picked(null, cleared: true)),
                  );
                }
                final option = options[allowClear ? index - 1 : index];
                return ListTile(
                  title: Text(labelOf(option), style: Txt.bodyStrong),
                  onTap: () => Navigator.of(sheetContext).pop(Picked(option)),
                );
              },
            ),
          ),
        ],
      ),
    ),
  );
}

/// A date field that shows the Arabic date and opens the calendar.
class AppDateField extends StatelessWidget {
  const AppDateField({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    this.hint,
    this.allowClear = true,
    this.fieldKey,
  });

  final String label;
  final String? value;
  final ValueChanged<String?> onChanged;
  final String? hint;
  final bool allowClear;
  final Key? fieldKey;

  @override
  Widget build(BuildContext context) {
    return AppField(
      label: label,
      child: Row(
        children: [
          Expanded(
            child: InkWell(
              key: fieldKey,
              onTap: () async {
                final initial = parseDateKey(value) ?? DateTime.now();
                final picked = await showDatePicker(
                  context: context,
                  initialDate: initial,
                  firstDate: DateTime(2015),
                  lastDate: DateTime(2100),
                  helpText: label,
                  cancelText: ArCommon.cancel,
                  confirmText: ArCommon.confirm,
                );
                if (picked != null) onChanged(dateKey(picked));
              },
              borderRadius: BorderRadius.circular(Radii.field),
              child: Container(
                height: 48,
                padding: const EdgeInsets.symmetric(horizontal: 14),
                decoration: BoxDecoration(
                  color: Palette.page,
                  borderRadius: BorderRadius.circular(Radii.field),
                  border: Border.all(color: Palette.border),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        value == null || value!.isEmpty
                            ? (hint ?? ArCommon.datePlaceholder)
                            : formatDate(value),
                        style: Txt.bodyStrong.copyWith(
                          color: value == null || value!.isEmpty ? Palette.mutedSoft : Palette.ink,
                        ),
                      ),
                    ),
                    const Icon(Icons.calendar_today_outlined, size: 16, color: Palette.muted),
                  ],
                ),
              ),
            ),
          ),
          if (allowClear && value != null && value!.isNotEmpty)
            IconButton(
              onPressed: () => onChanged(null),
              icon: const Icon(Icons.close_rounded, size: 18),
              color: Palette.muted,
              tooltip: ArCommon.none,
            ),
        ],
      ),
    );
  }
}

/// A search box that fills the width of a list's header.
class AppSearchField extends StatelessWidget {
  const AppSearchField({
    super.key,
    required this.controller,
    required this.onSubmitted,
    this.hint,
    this.onChanged,
  });

  final TextEditingController controller;
  final ValueChanged<String> onSubmitted;
  final ValueChanged<String>? onChanged;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: controller,
      textInputAction: TextInputAction.search,
      onSubmitted: onSubmitted,
      onChanged: onChanged,
      style: Txt.body,
      decoration: InputDecoration(
        hintText: hint ?? ArCommon.searchPlaceholder,
        prefixIcon: const Icon(Icons.search_rounded, size: 19, color: Palette.muted),
        suffixIcon: controller.text.isEmpty
            ? null
            : IconButton(
                icon: const Icon(Icons.close_rounded, size: 17),
                color: Palette.muted,
                onPressed: () {
                  controller.clear();
                  onSubmitted('');
                },
              ),
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      ),
    );
  }
}

/// The filter row: a line of chips that scrolls sideways, one of them lit.
class FilterChips extends StatelessWidget {
  const FilterChips({
    super.key,
    required this.options,
    required this.selected,
    required this.onSelected,
  });

  final List<FilterOption> options;
  final String selected;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 40,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: options.length,
        separatorBuilder: (_, __) => const SizedBox(width: 7),
        itemBuilder: (context, index) {
          final option = options[index];
          final active = option.value == selected;
          return InkWell(
            onTap: () => onSelected(option.value),
            borderRadius: BorderRadius.circular(Radii.pill),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 13),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: active ? Palette.brand : Palette.card,
                borderRadius: BorderRadius.circular(Radii.pill),
                border: Border.all(color: active ? Palette.brand : Palette.border),
              ),
              child: Row(
                children: [
                  Text(
                    option.label,
                    style: Txt.smallStrong.copyWith(
                      color: active ? Colors.white : Palette.inkSoft,
                    ),
                  ),
                  if (option.count != null && option.count! > 0) ...[
                    const SizedBox(width: 5),
                    Text(
                      formatCount(option.count),
                      style: Txt.smallStrong.copyWith(
                        fontSize: 10,
                        color: active ? Colors.white.withValues(alpha: 0.85) : Palette.mutedSoft,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class FilterOption {
  const FilterOption({required this.value, required this.label, this.count});

  final String value;
  final String label;
  final int? count;
}

/// The label over a group of fields inside a form sheet.
class FormSection extends StatelessWidget {
  const FormSection({super.key, required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(title, style: Txt.smallStrong.copyWith(color: Palette.brand)),
          ),
          ...children,
        ],
      ),
    );
  }
}

/// A switch row: a label on one side, the switch on the other, the whole row tappable.
class AppSwitchRow extends StatelessWidget {
  const AppSwitchRow({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    this.hint,
  });

  final String label;
  final bool value;
  final ValueChanged<bool> onChanged;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        onTap: () => onChanged(!value),
        borderRadius: BorderRadius.circular(Radii.field),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: Palette.page,
            borderRadius: BorderRadius.circular(Radii.field),
            border: Border.all(color: Palette.border),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: Txt.bodyStrong),
                    if (hint != null) Text(hint!, style: Txt.small),
                  ],
                ),
              ),
              Switch(value: value, onChanged: onChanged),
            ],
          ),
        ),
      ),
    );
  }
}
