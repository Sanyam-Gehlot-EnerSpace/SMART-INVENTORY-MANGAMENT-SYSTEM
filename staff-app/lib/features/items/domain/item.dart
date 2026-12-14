class Item {
  const Item({
    required this.id,
    required this.sku,
    required this.name,
    this.barcode,
    required this.categoryId,
    this.brandId,
    required this.unitId,
    this.imageUrl,
    this.costPrice,
    this.sellingPrice,
    required this.archived,
  });

  final String id;
  final String sku;
  final String name;
  final String? barcode;
  final String categoryId;
  final String? brandId;
  final String unitId;
  final String? imageUrl;
  final String? costPrice;
  final String? sellingPrice;
  final bool archived;

  factory Item.fromJson(Map<String, dynamic> json) {
    return Item(
      id: json['id'] as String,
      sku: json['sku'] as String,
      name: json['name'] as String,
      barcode: json['barcode'] as String?,
      categoryId: json['categoryId'] as String,
      brandId: json['brandId'] as String?,
      unitId: json['unitId'] as String,
      imageUrl: json['imageUrl'] as String?,
      costPrice: json['costPrice'] as String?,
      sellingPrice: json['sellingPrice'] as String?,
      archived: json['archived'] as bool? ?? false,
    );
  }
}
