def order_line(item):
    """Use checkout-time details where available; older lines still read the catalog."""
    variant = item.variant
    saved = (item.product_name, item.product_thumbnail, item.product_size, item.product_color)
    current = (variant.product.name, variant.product.thumbnail, variant.size, variant.color)
    name, thumbnail, size, color = (
        old if old is not None else live for old, live in zip(saved, current)
    )
    return {
        'id': item.id, 'product_id': variant.product_id, 'name': name, 'thumbnail': thumbnail,
        'size': size, 'color': color, 'quantity': item.quantity, 'unit_price': item.unit_price,
        'snapshot': all(value is not None for value in saved),
    }
