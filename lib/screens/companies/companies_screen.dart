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
import 'company_detail_screen.dart';
import 'company_form_screen.dart';

/// The companies the tenant sells to, searchable and paged.
class CompaniesScreen extends StatefulWidget {
  const CompaniesScreen({super.key});

  @override
  State<CompaniesScreen> createState() => _CompaniesScreenState();
}

class _CompaniesScreenState extends State<CompaniesScreen> {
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
            Text(ArCompanies.title, style: Txt.h2),
            Text(ArCompanies.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('companies_add'),
              onPressed: () async {
                final saved = await openCompanyForm(context);
                if (saved == true) _apply(_term);
              },
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArCompanies.addButton,
            ),
        ],
      ),
      body: PagedList<Company>(
        reloadToken: _reload,
        emptyMessage: _term.isEmpty ? ArCompanies.empty : ArCommon.noResults,
        header: [
          AppSearchField(
            key: const Key('companies_search'),
            controller: _search,
            hint: ArCompanies.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim()),
          ),
          const SizedBox(height: 10),
        ],
        load: (page) => scope.api.companiesPage(CompaniesQuery(page: page, search: _term)),
        itemBuilder: (context, company) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => CompanyDetailScreen(companyId: company.id),
              ),
            ),
            child: Row(
              children: [
                InitialAvatar(name: company.name, color: Palette.brand),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        company.name,
                        style: Txt.bodyStrong,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 1),
                      Text(
                        [company.industry, company.city].whereType<String>().join(' · '),
                        style: Txt.small.copyWith(fontSize: 11),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                if (company.phone != null)
                  Text(
                    company.phone!,
                    style: Txt.small.copyWith(fontSize: 10.5, color: Palette.brand),
                    textDirection: TextDirection.ltr,
                  ),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () async {
                final saved = await openCompanyForm(context);
                if (saved == true) _apply(_term);
              },
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArCompanies.addButton, style: Txt.button),
            )
          : null,
    );
  }
}
