/**
 * Where (0, 0) of `position: fixed` really is for an element: inside Nextcloud's content
 * area an ancestor can be the containing block (transform/filter/contain), so viewport
 * coordinates from getBoundingClientRect() land shifted. Measures by putting the element at
 * 0/0 for a moment; subtract the result from the wanted viewport position.
 */
export function fixedOrigin(el) {
	if (!el) {
		return { x: 0, y: 0 }
	}
	const { left, top } = el.style
	el.style.left = '0px'
	el.style.top = '0px'
	const r = el.getBoundingClientRect()
	el.style.left = left
	el.style.top = top
	return { x: r.left, y: r.top }
}
