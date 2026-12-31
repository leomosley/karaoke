# Latency

Voice travels as raw 16 bit audio over an unreliable WebRTC data channel, straight from the phone to the TV. Each packet repeats the previous block, so a single lost packet costs a few milliseconds instead of a gap. On the TV an audio worklet keeps the smallest buffer the network and the TV allow, and corrects clock drift by resampling.

## Bench

```sh
npm run bench
```

This sends audio through emulated wifi in Chromium and compares it with a standard WebRTC call.

The bench reports a harness floor, which is the delay of the test itself with no network. Subtract it from the other rows. Run it on an idle machine.

Median added delay over the harness floor (32 ms):

| Network | Standard WebRTC call | This app |
| --- | --- | --- |
| Good wifi | 53 ms | 10 ms |
| Busy wifi | 43 ms | 21 ms |
| Busy wifi, 6x slower CPU | 53 ms | 31 ms |
| Bad wifi with stalls | 75 ms | 75 ms |

Microphone and TV hardware delay comes on top. The TV shows its live estimate beside each singer.
