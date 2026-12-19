import 'package:flutter/material.dart';

import '../core/errors.dart';
import '../core/strings.dart';
import '../data/models.dart';
import 'cards.dart';
import '../core/theme.dart';
import 'states.dart';

/// A list that pages itself as the thumb reaches the end, which is how a phone reads a list
/// of two hundred records. The header scrolls with the rows, so a filter row is never pinned
/// over the content it filters.
class PagedList<V> extends StatefulWidget {
  const PagedList({
    super.key,
    required this.load,
    required this.itemBuilder,
    this.header = const [],
    this.emptyMessage,
    this.reloadToken = 0,
    this.padding = const EdgeInsets.fromLTRB(16, 4, 16, 24),
    this.onTotal,
  });

  final Future<Paged<V>> Function(int page) load;
  final Widget Function(BuildContext context, V item) itemBuilder;
  final List<Widget> header;
  final String? emptyMessage;

  /// Bump this to ask for the first page again: a new search, a new filter, or after a write.
  final int reloadToken;
  final EdgeInsets padding;
  final ValueChanged<int>? onTotal;

  @override
  State<PagedList<V>> createState() => PagedListState<V>();
}

class PagedListState<V> extends State<PagedList<V>> {
  final ScrollController _controller = ScrollController();
  final List<V> _items = [];
  int _page = 1;
  int _total = 0;
  bool _loading = false;
  bool _done = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _controller.addListener(_onScroll);
    _reset();
  }

  @override
  void didUpdateWidget(covariant PagedList<V> oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.reloadToken != widget.reloadToken) {
      _reset();
    }
  }

  @override
  void dispose() {
    _controller.removeListener(_onScroll);
    _controller.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_controller.hasClients) return;
    final position = _controller.position;
    if (position.pixels >= position.maxScrollExtent - 320) {
      _loadMore();
    }
  }

  /// Fetch the first page again, from the top.
  Future<void> refresh() async {
    await _reset();
  }

  Future<void> _reset() async {
    setState(() {
      _items.clear();
      _page = 1;
      _total = 0;
      _done = false;
      _error = null;
      _loading = false;
    });
    await _loadMore();
  }

  Future<void> _loadMore() async {
    if (_loading || _done) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await widget.load(_page);
      if (!mounted) return;
      setState(() {
        _items.addAll(result.rows);
        _total = result.total;
        _page += 1;
        _done = result.rows.isEmpty || _items.length >= result.total;
        _loading = false;
      });
      widget.onTotal?.call(_total);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_items.isEmpty && _error != null) {
      if (isPermissionError(_error)) return const NoPermissionState();
      return ErrorStateView(message: mapErrorToArabic(_error), onRetry: _reset);
    }
    if (_items.isEmpty && _loading) return const LoadingState();
    if (_items.isEmpty) {
      return ListView(
        controller: _controller,
        padding: widget.padding,
        children: [
          ...widget.header,
          const SizedBox(height: 12),
          EmptyState(
            message: widget.emptyMessage ?? ArCommon.noResults,
            action: TextButton(onPressed: refresh, child: const Text(ArErrors.retry)),
          ),
        ],
      );
    }

    return RefreshIndicator(
      onRefresh: refresh,
      color: Palette.brand,
      child: ListView.builder(
        controller: _controller,
        padding: widget.padding,
        itemCount: widget.header.length + _items.length + 2,
        itemBuilder: (context, index) {
          if (index < widget.header.length) return widget.header[index];
          final itemIndex = index - widget.header.length;
          if (itemIndex < _items.length) {
            return widget.itemBuilder(context, _items[itemIndex]);
          }
          if (itemIndex == _items.length) {
            if (_loading) {
              return const Padding(
                padding: EdgeInsets.symmetric(vertical: 18),
                child: Center(
                  child: SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ),
              );
            }
            if (_error != null) {
              return Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: TextButton(
                  onPressed: _loadMore,
                  child: Text(mapErrorToArabic(_error)),
                ),
              );
            }
            return CountLine(shown: _items.length, total: _total);
          }
          return const SizedBox(height: 8);
        },
      ),
    );
  }
}
