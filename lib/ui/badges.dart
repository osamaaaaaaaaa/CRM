import 'package:flutter/material.dart';

import '../core/strings.dart';
import '../core/theme.dart';

/// A small word with a colour behind it: a status, a priority, a stage.
class Pill extends StatelessWidget {
  const Pill({super.key, required this.label, required this.color, this.background, this.icon});

  final String label;
  final Color color;
  final Color? background;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: background ?? color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(Radii.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 11, color: color),
            const SizedBox(width: 4),
          ],
          Text(label, style: Txt.smallStrong.copyWith(color: color, fontSize: 10.5)),
        ],
      ),
    );
  }
}

Color leadStatusColor(String status) {
  switch (status) {
    case 'new':
      return Palette.sky;
    case 'contacted':
      return Palette.amber;
    case 'qualified':
      return Palette.brand;
    case 'won':
      return Palette.accent;
    case 'lost':
      return Palette.rose;
    default:
      return Palette.slate;
  }
}

String leadStatusLabel(String status) {
  switch (status) {
    case 'new':
      return ArLeadsStatuses.new_;
    case 'contacted':
      return ArLeadsStatuses.contacted;
    case 'qualified':
      return ArLeadsStatuses.qualified;
    case 'won':
      return ArLeadsStatuses.won;
    case 'lost':
      return ArLeadsStatuses.lost;
    default:
      return status;
  }
}

Widget leadStatusBadge(String status) =>
    Pill(label: leadStatusLabel(status), color: leadStatusColor(status));

Color priorityColor(String priority) {
  switch (priority) {
    case 'high':
      return Palette.amber;
    case 'low':
      return Palette.slate;
    default:
      return const Color(0xFF0D9488);
  }
}

String priorityLabel(String priority) {
  switch (priority) {
    case 'high':
      return ArCommonPriorities.high;
    case 'low':
      return ArCommonPriorities.low;
    default:
      return ArCommonPriorities.medium;
  }
}

Widget priorityBadge(String priority) =>
    Pill(label: priorityLabel(priority), color: priorityColor(priority));

String invoiceStatusLabel(String status) {
  switch (status) {
    case 'draft':
      return ArInvoicesStatuses.draft;
    case 'sent':
      return ArInvoicesStatuses.sent;
    case 'partially_paid':
      return ArInvoicesStatuses.partially_paid;
    case 'paid':
      return ArInvoicesStatuses.paid;
    case 'overdue':
      return ArInvoicesStatuses.overdue;
    case 'void':
      return ArInvoicesStatuses.void_;
    default:
      return status;
  }
}

Color invoiceStatusColor(String status) {
  switch (status) {
    case 'paid':
      return Palette.accent;
    case 'partially_paid':
      return Palette.sky;
    case 'overdue':
      return Palette.rose;
    case 'void':
      return Palette.slate;
    case 'sent':
      return Palette.brand;
    default:
      return Palette.muted;
  }
}

Widget invoiceStatusBadge(String status) =>
    Pill(label: invoiceStatusLabel(status), color: invoiceStatusColor(status));

String quotationStatusLabel(String status) {
  switch (status) {
    case 'draft':
      return ArQuotationsStatuses.draft;
    case 'sent':
      return ArQuotationsStatuses.sent;
    case 'accepted':
      return ArQuotationsStatuses.accepted;
    case 'rejected':
      return ArQuotationsStatuses.rejected;
    case 'expired':
      return ArQuotationsStatuses.expired;
    default:
      return status;
  }
}

Color quotationStatusColor(String status) {
  switch (status) {
    case 'accepted':
      return Palette.accent;
    case 'rejected':
      return Palette.rose;
    case 'expired':
      return Palette.amber;
    case 'sent':
      return Palette.brand;
    default:
      return Palette.muted;
  }
}

Widget quotationStatusBadge(String status) =>
    Pill(label: quotationStatusLabel(status), color: quotationStatusColor(status));

String unitStatusLabel(String status) {
  switch (status) {
    case 'available':
      return ArUnitsStatuses.available;
    case 'reserved':
      return ArUnitsStatuses.reserved;
    case 'contracted':
      return ArUnitsStatuses.contracted;
    case 'sold':
      return ArUnitsStatuses.sold;
    default:
      return status;
  }
}

Color unitStatusColor(String status) {
  switch (status) {
    case 'available':
      return Palette.accent;
    case 'reserved':
      return Palette.amber;
    case 'contracted':
      return Palette.brand;
    case 'sold':
      return Palette.slate;
    default:
      return Palette.muted;
  }
}

Widget unitStatusBadge(String status) =>
    Pill(label: unitStatusLabel(status), color: unitStatusColor(status));

String unitTypeLabel(String type) {
  switch (type) {
    case 'residential':
      return ArUnitsTypes.residential;
    case 'commercial':
      return ArUnitsTypes.commercial;
    case 'administrative':
      return ArUnitsTypes.administrative;
    default:
      return type;
  }
}

String activityKindLabel(String kind) {
  switch (kind) {
    case 'call':
      return ArActivitiesKinds.call;
    case 'whatsapp':
      return ArActivitiesKinds.whatsapp;
    case 'meeting':
      return ArActivitiesKinds.meeting;
    case 'email':
      return ArActivitiesKinds.email;
    case 'note':
      return ArActivitiesKinds.note;
    case 'task':
      return ArActivitiesKinds.task;
    default:
      return kind;
  }
}

IconData activityKindIcon(String kind) {
  switch (kind) {
    case 'call':
      return Icons.call_outlined;
    case 'whatsapp':
      return Icons.chat_bubble_outline_rounded;
    case 'meeting':
      return Icons.event_outlined;
    case 'email':
      return Icons.mail_outline_rounded;
    case 'note':
      return Icons.sticky_note_2_outlined;
    default:
      return Icons.check_circle_outline_rounded;
  }
}

String roleLabel(String role) {
  switch (role) {
    case 'owner':
      return ArTeamRoles.owner;
    case 'admin':
      return ArTeamRoles.admin;
    case 'sales':
      return ArTeamRoles.sales;
    case 'support':
      return ArTeamRoles.support;
    case 'viewer':
      return ArTeamRoles.viewer;
    default:
      return role;
  }
}

/// The dot that carries a stage's colour, used in lists and on the board.
class ColorDot extends StatelessWidget {
  const ColorDot({super.key, required this.color, this.size = 10});

  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: color, shape: BoxShape.circle),
    );
  }
}

/// A record's first letter, so a list of names has a face at its start.
class InitialAvatar extends StatelessWidget {
  const InitialAvatar({super.key, required this.name, this.color = Palette.brand, this.size = 36});

  final String name;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final letter = name.trim().isEmpty ? '؟' : name.trim().characters.first;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), shape: BoxShape.circle),
      child: Text(
        letter,
        style: Txt.bodyStrong.copyWith(color: color, fontSize: size * 0.4),
      ),
    );
  }
}
