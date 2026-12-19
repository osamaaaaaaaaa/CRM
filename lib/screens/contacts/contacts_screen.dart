import 'package:flutter/material.dart';

import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/fields.dart';
import '../../ui/paged_list.dart';
import '../../ui/scope.dart';
import 'contact_detail_screen.dart';
import 'contact_form_screen.dart';

/// The people the company deals with, searchable, paged, and one tap from a call.
class ContactsScreen extends StatefulWidget {
  const ContactsScreen({super.key});

  @override
  State<ContactsScreen> createState() => _ContactsScreenState();
}

class _ContactsScreenState extends State<ContactsScreen> {
  final _search = TextEditingController();
  String _term = '';
  int _reload = 0;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _apply(String term) {
    setState(() {
      _term = term;
      _reload += 1;
    });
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
            Text(ArContacts.title, style: Txt.h2),
            Text(ArContacts.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('contacts_add'),
              onPressed: () async {
                final saved = await openContactForm(context);
                if (saved == true) _apply(_term);
              },
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArContacts.addButton,
            ),
        ],
      ),
      body: PagedList<Contact>(
        reloadToken: _reload,
        emptyMessage: _term.isEmpty ? ArContacts.empty : ArCommon.noResults,
        header: [
          AppSearchField(
            key: const Key('contacts_search'),
            controller: _search,
            hint: ArContacts.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim()),
          ),
          const SizedBox(height: 10),
        ],
        load: (page) => scope.api.contactsPage(ContactsQuery(page: page, search: _term)),
        itemBuilder: (context, contact) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => ContactDetailScreen(contactId: contact.id)),
            ),
            child: Row(
              children: [
                InitialAvatar(name: contact.name, color: Palette.violet),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        contact.name,
                        style: Txt.bodyStrong,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      if (contact.jobTitle != null)
                        Text(
                          contact.jobTitle!,
                          style: Txt.small.copyWith(fontSize: 11),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      if (contact.phone != null)
                        Text(
                          contact.phone!,
                          style: Txt.small.copyWith(fontSize: 11, color: Palette.brand),
                          textDirection: TextDirection.ltr,
                        ),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_left_rounded, size: 18, color: Palette.mutedSoft),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () async {
                final saved = await openContactForm(context);
                if (saved == true) _apply(_term);
              },
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArContacts.addButton, style: Txt.button),
            )
          : null,
    );
  }
}
