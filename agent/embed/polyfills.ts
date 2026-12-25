// iOS gained both functions with version 15.4, and Android with WebView 93. Older ones are still in
// use, because some phones never update their system web view.
Object.hasOwn ??= function hasOwn(target: object, key: PropertyKey) {
  return Object.prototype.hasOwnProperty.call(target, key)
}

Array.prototype.at ??= function at<T>(this: T[], index: number) {
  return this[index < 0 ? this.length + index : index]
}
