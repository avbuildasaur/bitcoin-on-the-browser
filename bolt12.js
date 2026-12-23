// BOLT 12 offer encoding (lightning/bolts 12-offer-encoding.md).
// The string is bech32-style data with no checksum. An offer that includes
// offer_paths may omit offer_issuer_id, so the recipient node key is absent.
(function (root) {
  var CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

  function bytesOf(value) {
    if (value instanceof Uint8Array) return value;
    return new Uint8Array(value);
  }

  function tlv(type, value) {
    var data = bytesOf(value);
    if (type > 252 || data.length > 252) throw new Error("TLV field too large");
    var out = new Uint8Array(2 + data.length);
    out[0] = type;
    out[1] = data.length;
    out.set(data, 2);
    return out;
  }

  function concat(parts) {
    var len = 0;
    for (var i = 0; i < parts.length; i++) len += parts[i].length;
    var out = new Uint8Array(len);
    var offset = 0;
    for (var j = 0; j < parts.length; j++) {
      out.set(parts[j], offset);
      offset += parts[j].length;
    }
    return out;
  }

  function toFiveBits(raw) {
    var acc = 0;
    var bits = 0;
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      acc = (acc << 8) | raw[i];
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        out.push((acc >> bits) & 31);
      }
    }
    if (bits) out.push((acc << (5 - bits)) & 31);
    return out;
  }

  function encodeOffer(records) {
    var parts = records
      .slice()
      .sort(function (a, b) {
        return a.type - b.type;
      })
      .map(function (record) {
        return tlv(record.type, record.value);
      });
    var five = toFiveBits(concat(parts));
    var text = "lno1";
    for (var i = 0; i < five.length; i++) text += CHARSET[five[i]];
    return text;
  }

  // introduction node id || blinding point || hop count || hops
  // A hop is blinded node id || u16be ciphertext length || ciphertext.
  function blindedPath(intro, pathKey, hops) {
    if (!hops.length) throw new Error("blinded path needs a hop");
    var parts = [bytesOf(intro), bytesOf(pathKey), new Uint8Array([hops.length])];
    for (var i = 0; i < hops.length; i++) {
      var enc = bytesOf(hops[i].encrypted);
      parts.push(bytesOf(hops[i].nodeId));
      parts.push(new Uint8Array([(enc.length >> 8) & 255, enc.length & 255]));
      parts.push(enc);
    }
    return concat(parts);
  }

  function fromFiveBits(five) {
    var acc = 0;
    var bits = 0;
    var out = [];
    for (var i = 0; i < five.length; i++) {
      acc = (acc << 5) | five[i];
      bits += 5;
      while (bits >= 8) {
        bits -= 8;
        out.push((acc >> bits) & 255);
      }
    }
    return new Uint8Array(out);
  }

  function readBigsize(bytes, index) {
    var first = bytes[index];
    if (first < 253) return { value: first, next: index + 1 };
    if (first === 253) {
      return { value: (bytes[index + 1] << 8) | bytes[index + 2], next: index + 3 };
    }
    if (first === 254) {
      var value = 0;
      for (var i = 1; i <= 4; i++) value = value * 256 + bytes[index + i];
      return { value: value, next: index + 5 };
    }
    throw new Error("TLV integer too large");
  }

  function parseTlv(bytes) {
    var records = [];
    var i = 0;
    while (i < bytes.length) {
      var type = readBigsize(bytes, i);
      var len = readBigsize(bytes, type.next);
      var end = len.next + len.value;
      if (end > bytes.length) throw new Error("TLV truncated");
      records.push({ type: type.value, value: bytes.slice(len.next, end) });
      i = end;
    }
    return records;
  }

  function decodeOffer(text) {
    var body = String(text).trim().toLowerCase();
    if (body.slice(0, 4) !== "lno1") throw new Error("not a BOLT 12 offer");
    var five = [];
    for (var i = 4; i < body.length; i++) {
      var value = CHARSET.indexOf(body.charAt(i));
      if (value < 0) throw new Error("bad offer character");
      five.push(value);
    }
    return parseTlv(fromFiveBits(five));
  }

  root.Bolt12 = {
    encodeOffer: encodeOffer,
    decodeOffer: decodeOffer,
    blindedPath: blindedPath,
  };
})(typeof window !== "undefined" ? window : globalThis);
