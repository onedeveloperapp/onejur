// Any other address closes the drawer: a slot keeps what it showed until a route of its own matches, so every address
// that is not the drawer's matches this one, which draws nothing.
export default function NoDrawer() {
  return null;
}
