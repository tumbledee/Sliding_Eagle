(function (root) {
  class Playlist {
    constructor(n) { this.random = false; this.reset(n || 0, 0); }
    reset(n, start) {
      this.n = n;
      this.idx = n ? Math.min(Math.max(start || 0, 0), n - 1) : 0;
      this.hist = [this.idx];
      this.hpos = 0;
      this.bag = [];
    }
    setRandom(on) {
      this.random = !!on;
      this.hist = [this.idx];
      this.hpos = 0;
      this.bag = [];
    }
    _pick() {
      if (this.n <= 1) return 0;
      if (!this.bag.length) {
        for (let i = 0; i < this.n; i++) if (i !== this.idx) this.bag.push(i);
      }
      const k = Math.floor(Math.random() * this.bag.length);
      return this.bag.splice(k, 1)[0];
    }
    next() {
      if (!this.n) return -1;
      if (this.random) {
        if (this.hpos < this.hist.length - 1) {
          this.hpos++;
          this.idx = this.hist[this.hpos];
        } else {
          this.idx = this._pick();
          this.hist.push(this.idx);
          if (this.hist.length > 1000) this.hist.shift();
          this.hpos = this.hist.length - 1;
        }
      } else {
        this.idx = (this.idx + 1) % this.n;
      }
      return this.idx;
    }
    prev() {
      if (!this.n) return -1;
      if (this.random) {
        if (this.hpos > 0) { this.hpos--; this.idx = this.hist[this.hpos]; }
      } else {
        this.idx = (this.idx - 1 + this.n) % this.n;
      }
      return this.idx;
    }
  }
  root.Playlist = Playlist;
  if (typeof module !== 'undefined' && module.exports) module.exports = Playlist;
})(typeof window !== 'undefined' ? window : globalThis);
