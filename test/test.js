/* eslint-env mocha */

'use strict'

/**
 * Module dependencies.
 */

const os = require('os')
const assert = require('assert')
const { Readable } = require('stream')
const Speaker = require('../')

const endianness = os.endianness()
const opposite = endianness === 'LE' ? 'BE' : 'LE'

// a stream of silence that never ends
function flowing () {
  return new Readable({
    read () {
      this.push(Buffer.alloc(4096))
    }
  })
}

describe('exports', function () {
  it('should export a Function', function () {
    assert.strictEqual('function', typeof Speaker)
  })

  it('should have an "api_version" property', function () {
    assert(Object.prototype.hasOwnProperty.call(Speaker, 'api_version'))
    assert('number', typeof Speaker.api_version)
  })

  it('should have a "description" property', function () {
    assert(Object.prototype.hasOwnProperty.call(Speaker, 'description'))
    assert('string', typeof Speaker.description)
  })

  it('should have a "module_name" property', function () {
    assert(Object.prototype.hasOwnProperty.call(Speaker, 'module_name'))
    assert('string', typeof Speaker.module_name)
  })
})

describe('Speaker', function () {
  it('should return a Speaker instance', function () {
    const s = new Speaker()
    assert(s instanceof Speaker)
  })

  it('should be a writable stream', function () {
    const s = new Speaker()
    assert.strictEqual(s.writable, true)
    assert.notStrictEqual(s.readable, true)
  })

  it('should emit an "open" event after the first write()', function (done) {
    const s = new Speaker()
    let called = false
    s.on('open', function () {
      called = true
      done()
    })
    assert.strictEqual(called, false)
    s.write(Buffer.alloc(0))
  })

  it('should emit a "flush" event after end()', function (done) {
    const s = new Speaker()
    let called = false
    s.on('flush', function () {
      called = true
      done()
    })
    assert.strictEqual(called, false)
    s.end(Buffer.alloc(0))
  })

  it('should emit a "close" event after end()', function (done) {
    this.slow(1000)
    const s = new Speaker()
    let called = false
    s.on('close', function () {
      called = true
      done()
    })
    assert.strictEqual(called, false)
    s.end(Buffer.alloc(0))
  })

  it('should not emit a "close" event when the backend is closed', function (done) {
    const s = new Speaker()
    let count = 0
    s.on('close', function () {
      count++
    })
    s.write(Buffer.alloc(0))
    s.close()
    s.close()
    setTimeout(function () {
      assert.strictEqual(0, count)
      done()
    }, 50)
  })

  it('should only emit one "close" event after end()', function (done) {
    const s = new Speaker()
    let count = 0
    s.on('close', function () {
      count++
    })
    s.on('finish', function () {
      // the backend closing must not emit a "close" on top of the stream's
      setTimeout(function () {
        assert.strictEqual(1, count)
        done()
      }, 50)
    })
    s.end(Buffer.alloc(0))
  })

  // The source resumes on "drain", but only on the next tick. Stopping the
  // speaker in between used to let that resume write past the end.
  function stopWhileSourceResumes (stop, done) {
    const s = new Speaker()
    s.once('error', done)
    s.once('close', function () {
      // give the source a chance to write after the end
      setTimeout(function () {
        s.removeListener('error', done)
        done()
      }, 50)
    })
    flowing().pipe(s)
    s.once('drain', function () {
      Promise.resolve().then(function () {
        stop(s)
      })
    })
  }

  it('should detach a piped stream that is still flowing on close()', function (done) {
    stopWhileSourceResumes(function (s) {
      s.close(false)
      s.end()
    }, done)
  })

  it('should detach a piped stream that is still flowing on end()', function (done) {
    stopWhileSourceResumes(function (s) {
      s.end()
    }, done)
  })

  it('should accept a device option', function (done) {
    const s = new Speaker({ device: 'test' })

    assert.strictEqual(s.device, 'test')

    s.on('close', done)
    s.end(Buffer.alloc(0))
  })

  it('should not throw an Error if native "endianness" is specified', function () {
    assert.doesNotThrow(function () {
      // eslint-disable-next-line no-new
      new Speaker({ endianness: endianness })
    })
  })

  it('should throw an Error if non-native "endianness" is specified', function () {
    assert.throws(function () {
      // eslint-disable-next-line no-new
      new Speaker({ endianness: opposite })
    })
  })

  it('should throw an Error if a non-supported "format" is specified', function (done) {
    const speaker = new Speaker({
      bitDepth: 31,
      signed: true
    })
    speaker.once('error', (err) => {
      assert.strictEqual('invalid PCM format specified', err.message)
      done()
    })
    speaker.write('a')
  })
})
