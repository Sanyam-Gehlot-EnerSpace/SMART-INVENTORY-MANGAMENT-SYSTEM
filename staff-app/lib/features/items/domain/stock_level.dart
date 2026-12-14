import 'item.dart';

enum StockHealth {
  healthy('HEALTHY'),
  low('LOW'),
  out('OUT');

  const StockHealth(this.value);
  final String value;

  static StockHealth fromString(String raw) {
    return StockHealth.values.firstWhere(
      (e) => e.value == raw,
      orElse: () => StockHealth.healthy,
    );
  }
}

class StockLevel {
  const StockLevel({
    required this.itemId,
    required this.itemName,
    required this.sku,
    required this.locationId,
    this.locationName,
    this.binId,
    this.binCode,
    this.imageUrl,
    this.unitSymbol,
    required this.onHand,
    required this.reserved,
    required this.available,
    required this.damaged,
    required this.inTransit,
    this.reorderLevel,
    required this.health,
  });

  final String itemId;
  final String itemName;
  final String sku;
  final String locationId;
  final String? locationName;
  final String? binId;
  final String? binCode;
  final String? imageUrl;
  final String? unitSymbol;
  final num onHand;
  final num reserved;
  final num available;
  final num damaged;
  final num inTransit;
  final num? reorderLevel;
  final StockHealth health;

  factory StockLevel.fromJson(Map<String, dynamic> json) {
    return StockLevel(
      itemId: json['itemId'] as String,
      itemName: json['itemName'] as String,
      sku: json['sku'] as String,
      locationId: json['locationId'] as String,
      locationName: json['locationName'] as String?,
      binId: json['binId'] as String?,
      binCode: json['binCode'] as String?,
      imageUrl: json['imageUrl'] as String?,
      unitSymbol: json['unitSymbol'] as String?,
      onHand: json['onHand'] as num,
      reserved: json['reserved'] as num,
      available: json['available'] as num,
      damaged: json['damaged'] as num,
      inTransit: json['inTransit'] as num,
      reorderLevel: json['reorderLevel'] as num?,
      health: StockHealth.fromString(json['health'] as String),
    );
  }
}

class ItemLookupResult {
  const ItemLookupResult({
    required this.item,
    required this.stock,
  });

  final Item item;
  final List<StockLevel> stock;

  factory ItemLookupResult.fromJson(Map<String, dynamic> json) {
    final stockRaw = json['stock'] as List<dynamic>? ?? const [];
    return ItemLookupResult(
      item: Item.fromJson(json),
      stock: stockRaw
          .map((e) => StockLevel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}
