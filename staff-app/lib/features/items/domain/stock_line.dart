class StockLineInput {
  const StockLineInput({
    required this.itemId,
    required this.qty,
    this.binId,
  });

  final String itemId;
  final num qty;
  final String? binId;

  Map<String, dynamic> toJson() {
    return {
      'itemId': itemId,
      'qty': qty,
      if (binId != null && binId!.isNotEmpty) 'binId': binId,
    };
  }
}

class StockLineDraft {
  StockLineDraft({
    required this.itemId,
    required this.itemName,
    required this.sku,
    this.unitSymbol,
    this.binId,
    this.binCode,
    this.qty = 1,
    this.available,
  });

  final String itemId;
  final String itemName;
  final String sku;
  final String? unitSymbol;
  String? binId;
  String? binCode;
  num qty;
  final num? available;

  factory StockLineDraft.fromJson(Map<String, dynamic> json) {
    return StockLineDraft(
      itemId: json['itemId'] as String,
      itemName: json['itemName'] as String,
      sku: json['sku'] as String,
      unitSymbol: json['unitSymbol'] as String?,
      binId: json['binId'] as String?,
      binCode: json['binCode'] as String?,
      qty: json['qty'] as num? ?? 1,
      available: json['available'] as num?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'itemId': itemId,
      'itemName': itemName,
      'sku': sku,
      'unitSymbol': unitSymbol,
      'binId': binId,
      'binCode': binCode,
      'qty': qty,
      'available': available,
    };
  }

  StockLineInput toInput() => StockLineInput(
        itemId: itemId,
        qty: qty,
        binId: binId,
      );
}
