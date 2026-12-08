function Card({
  children,
  variant = 'default',
  elevated = false,
  className = '',
  as: Component = 'div',
  ...props
}) {
  const variantClass =
    variant === 'sage'
      ? 'card-sage'
      : variant === 'beige'
        ? 'card-beige'
        : '';

  const elevatedClass = elevated ? 'card-elevated' : '';
  const classes = `card ${variantClass} ${elevatedClass} ${className}`.trim();

  return (
    <Component className={classes} {...props}>
      {children}
    </Component>
  );
}

export default Card;
