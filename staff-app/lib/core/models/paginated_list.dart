class PaginatedList<T> {
  const PaginatedList({
    required this.items,
    required this.page,
    required this.limit,
    required this.total,
    this.isLoadingMore = false,
  });

  final List<T> items;
  final int page;
  final int limit;
  final int total;
  final bool isLoadingMore;

  bool get hasMore => items.length < total;

  PaginatedList<T> copyWith({
    List<T>? items,
    int? page,
    int? limit,
    int? total,
    bool? isLoadingMore,
  }) {
    return PaginatedList<T>(
      items: items ?? this.items,
      page: page ?? this.page,
      limit: limit ?? this.limit,
      total: total ?? this.total,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
    );
  }
}
