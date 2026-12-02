self.__MIDDLEWARE_MATCHERS = [
  {
    "regexp": "^(?:\\/(_next\\/data\\/[^/]{1,}))?(?:\\/((?!_next\\/static|_next\\/image|icons\\/|images\\/|favicon\\.ico|icon\\.svg|sw\\.js|manifest\\.webmanifest|robots\\.txt).*))(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$",
    "originalSource": "/((?!_next/static|_next/image|icons/|images/|favicon\\.ico|icon\\.svg|sw\\.js|manifest\\.webmanifest|robots\\.txt).*)"
  }
];self.__MIDDLEWARE_MATCHERS_CB && self.__MIDDLEWARE_MATCHERS_CB()