const BaseJSDOMEnvironment = require('@jest/environment-jsdom-abstract').default
const jsdom = require('jsdom')

class JsdomEnvironment extends BaseJSDOMEnvironment {
  constructor(config, context) {
    super(config, context, jsdom)
  }
}

module.exports = JsdomEnvironment
