import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';

/// The company's people, and the invitation that brings the next one in.
///
/// An invitation is a link the owner sends himself: the token is the whole secret, so the sheet
/// keeps it on screen until it is used or revoked instead of showing it once and losing it.
class TeamScreen extends StatefulWidget {
  const TeamScreen({super.key});

  @override
  State<TeamScreen> createState() => _TeamScreenState();
}

class _TeamScreenState extends State<TeamScreen> with ScopeLoader<TeamScreen> {
  late Future<({List<TeamMember> members, List<TeamInvite> invites})> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({List<TeamMember> members, List<TeamInvite> invites})> _load() async {
    final api = AppScope.read(context).api;
    final members = await api.teamMembers();
    List<TeamInvite> invites;
    try {
      invites = await api.teamInvites();
    } catch (_) {
      // A company that has never invited anyone has nothing to list.
      invites = const [];
    }
    return (members: members, invites: invites);
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _invite() async {
    final created = await showAppSheet<bool>(
      context,
      title: ArTeam.inviteButton,
      subtitle: ArTeam.inviteSheetSubtitle,
      builder: (_) => const _InviteSheet(),
    );
    if (created == true) _reload();
  }

  Future<void> _revoke(TeamInvite invite) async {
    final confirmed = await confirmAction(
      context,
      title: ArTeamInvite.revoke,
      message: invite.email,
      confirmLabel: ArTeamInvite.revoke,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.revokeInvite(invite.id),
      success: ArTeamInvite.revoked,
    );
    if (ok) _reload();
  }

  Future<void> _remove(TeamMember member) async {
    final confirmed = await confirmAction(
      context,
      title: ArTeam.removeConfirmTitle,
      message: ArTeam.removeConfirmMessage,
      confirmLabel: ArTeam.removeButton,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.removeMember(member.membershipId),
      success: ArCommon.toastDeleted,
    );
    if (ok) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(ArTeam.title, style: Txt.h2),
            Text(ArTeam.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canManage)
            IconButton(
              key: const Key('team_invite'),
              onPressed: _invite,
              icon: const Icon(Icons.person_add_alt_1_rounded, size: 20),
              tooltip: ArTeam.inviteButton,
            ),
        ],
      ),
      body: FutureBuilder<({List<TeamMember> members, List<TeamInvite> invites})>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
          if (snapshot.hasError) {
            return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
          }
          final data = snapshot.data!;
          return RefreshIndicator(
            onRefresh: () async {
              _reload();
              await _future;
            },
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                AppCard(
                  child: Row(
                    children: [
                      const Icon(Icons.groups_outlined, size: 20, color: Palette.brand),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(ArTeam.membersCountLabel, style: Txt.bodyStrong),
                      ),
                      Text(formatCount(data.members.length), style: Txt.money.copyWith(fontSize: 18)),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                SectionTitle(
                  title: ArTeam.title,
                  actionLabel: scope.canManage ? ArTeam.inviteButton : null,
                  onAction: scope.canManage ? _invite : null,
                ),
                if (data.members.isEmpty)
                  AppCard(child: const InlineEmpty(message: ArTeam.empty))
                else
                  for (final member in data.members)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: AppCard(
                        padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
                        child: Row(
                          children: [
                            InitialAvatar(name: member.name, size: 34),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(member.name, style: Txt.bodyStrong, maxLines: 1),
                                  Text(
                                    member.email ?? '',
                                    style: Txt.small.copyWith(fontSize: 10.5),
                                    textDirection: TextDirection.ltr,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ],
                              ),
                            ),
                            Pill(label: roleLabel(member.role), color: Palette.brand),
                            if (scope.canManage && member.role != 'owner')
                              IconButton(
                                onPressed: () => _remove(member),
                                icon: const Icon(Icons.person_remove_outlined, size: 18),
                                color: Palette.muted,
                                tooltip: ArTeam.removeButton,
                                visualDensity: VisualDensity.compact,
                              ),
                          ],
                        ),
                      ),
                    ),
                if (data.invites.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  SectionTitle(title: ArTeamInvite.pendingTitle),
                  for (final invite in data.invites)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: AppCard(
                        padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
                        child: Row(
                          children: [
                            const Icon(Icons.mail_outline_rounded, size: 18, color: Palette.amber),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(invite.name, style: Txt.bodyStrong, maxLines: 1),
                                  Text(
                                    invite.email,
                                    style: Txt.small.copyWith(fontSize: 10.5),
                                    textDirection: TextDirection.ltr,
                                  ),
                                ],
                              ),
                            ),
                            Pill(label: roleLabel(invite.role), color: Palette.amber),
                            if (scope.canManage)
                              IconButton(
                                onPressed: () => _revoke(invite),
                                icon: const Icon(Icons.close_rounded, size: 17),
                                color: Palette.muted,
                                tooltip: ArTeamInvite.revoke,
                                visualDensity: VisualDensity.compact,
                              ),
                          ],
                        ),
                      ),
                    ),
                ],
                const SizedBox(height: 8),
                Text(ArTeam.permissionsGuideTitle, style: Txt.smallStrong),
                const SizedBox(height: 4),
                for (final role in const ['owner', 'admin', 'sales', 'support', 'viewer'])
                  Padding(
                    padding: const EdgeInsets.only(bottom: 3),
                    child: Row(
                      children: [
                        SizedBox(width: 54, child: Text(roleLabel(role), style: Txt.smallStrong)),
                        Expanded(child: Text(roleDescription(role), style: Txt.small)),
                      ],
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

String roleDescription(String role) {
  switch (role) {
    case 'owner':
      return ArTeamRoleDescriptions.owner;
    case 'admin':
      return ArTeamRoleDescriptions.admin;
    case 'sales':
      return ArTeamRoleDescriptions.sales;
    case 'support':
      return ArTeamRoleDescriptions.support;
    default:
      return ArTeamRoleDescriptions.viewer;
  }
}

/// The invitation itself: who it is for, what they will be able to do, and the link to send.
class _InviteSheet extends StatefulWidget {
  const _InviteSheet();

  @override
  State<_InviteSheet> createState() => _InviteSheetState();
}

class _InviteSheetState extends State<_InviteSheet> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  String _role = 'sales';
  String? _link;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() { _busy = true; });
    final api = AppScope.read(context).api;
    try {
      final invite = await api.createInvite(
        email: _email.text,
        fullName: _name.text,
        role: _role,
      );
      if (!mounted) return;
      setState(() {
        _link = 'https://rawafed-crm.web.app/join/${invite.token}';
        _busy = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = mapErrorToArabic(error);
      });
    }
  }

  Future<void> _copy() async {
    if (_link == null) return;
    await Clipboard.setData(ClipboardData(text: _link!));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text(ArTeamInvite.copied)),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_link != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            fillTemplate(ArTeamInvite.readyTitle, {'name': _name.text.trim()}),
            style: Txt.bodyStrong,
          ),
          const SizedBox(height: 6),
          Text(ArTeamInvite.readyBody, style: Txt.small),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Palette.page,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: Palette.border),
            ),
            child: SelectableText(
              _link!,
              key: const Key('invite_link'),
              style: Txt.small.copyWith(fontSize: 11),
              textDirection: TextDirection.ltr,
            ),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            key: const Key('invite_copy'),
            onPressed: _copy,
            icon: const Icon(Icons.copy_rounded, size: 17),
            label: Text(ArTeamInvite.copy),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(ArCommon.close),
          ),
        ],
      );
    }
    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(_error!, style: Txt.small.copyWith(color: Palette.rose)),
            ),
          AppTextField(
            fieldKey: const Key('invite_name'),
            label: ArTeam.nameLabel,
            controller: _name,
            validator: (value) => (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
          ),
          AppTextField(
            fieldKey: const Key('invite_email'),
            label: ArTeam.emailLabel,
            controller: _email,
            ltr: true,
            keyboardType: TextInputType.emailAddress,
            validator: (value) {
              final text = (value ?? '').trim();
              if (text.isEmpty) return ArValidation.required_;
              return text.contains('@') ? null : ArValidation.invalidEmail;
            },
          ),
          AppPicker<String>(
            keyValue: const Key('invite_role'),
            label: ArTeam.roleLabel,
            value: _role,
            allowClear: false,
            options: const ['admin', 'sales', 'support', 'viewer'],
            labelOf: roleLabel,
            onChanged: (value) => setState(() { _role = value ?? 'sales'; }),
          ),
          SheetActions(
            onSubmit: _create,
            busy: _busy,
            submitLabel: ArTeamInvite.createButton,
            onCancel: () => Navigator.of(context).pop(false),
          ),
        ],
      ),
    );
  }
}
