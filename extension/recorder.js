// SnapUI Screen Recorder Module
// Uses MediaRecorder API with WebM/VP9 encoding

class SnapUIRecorder {
    constructor() {
        this.recorder = null;
        this.stream = null;
        this.chunks = [];
        this.state = 'idle'; // idle | recording | paused | stopped
        this.startTime = null;
        this.timerInterval = null;
        this.onStateChange = null;
        this.onTimerTick = null;
        this.onComplete = null;
    }

    async start(sourceType = 'tab') {
        const displaySurfaceMap = {
            tab: 'browser',
            window: 'window',
            screen: 'monitor'
        };

        try {
            this.stream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    displaySurface: displaySurfaceMap[sourceType] || 'browser',
                    frameRate: 30,
                    width: { ideal: 1920 },
                    height: { ideal: 1080 }
                },
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    sampleRate: 44100
                }
            });

            this.chunks = [];

            // Select best codec
            const mimeType = this._getSupportedMimeType();
            this.recorder = new MediaRecorder(this.stream, { mimeType, videoBitsPerSecond: 2500000 });

            this.recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) this.chunks.push(e.data);
            };

            this.recorder.onstop = () => this._onStop();
            this.recorder.onerror = (e) => console.error('SnapUI Recorder error:', e);

            // Stop if user ends share via browser UI
            this.stream.getVideoTracks()[0].onended = () => this.stop();

            this.recorder.start(1000); // Collect data every 1s
            this.state = 'recording';
            this.startTime = Date.now();
            this._startTimer();
            this._notify();

        } catch (err) {
            if (err.name !== 'NotAllowedError') {
                throw err;
            }
            // User cancelled the picker — silent
        }
    }

    stop() {
        if (!this.recorder || this.state === 'idle' || this.state === 'stopped') return;
        this.recorder.stop();
        this._stopStream();
        this._stopTimer();
        this.state = 'stopped';
        this._notify();
    }

    pause() {
        if (this.recorder?.state === 'recording') {
            this.recorder.pause();
            this.state = 'paused';
            this._stopTimer();
            this._notify();
        }
    }

    resume() {
        if (this.recorder?.state === 'paused') {
            this.recorder.resume();
            this.state = 'recording';
            this._startTimer();
            this._notify();
        }
    }

    getBlob() {
        const mimeType = this._getSupportedMimeType();
        return new Blob(this.chunks, { type: mimeType });
    }

    getDataUrl() {
        return new Promise(resolve => {
            const blob = this.getBlob();
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.readAsDataURL(blob);
        });
    }

    download(filename) {
        const blob = this.getBlob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || `snapui-recording-${Date.now()}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    getDuration() {
        if (!this.startTime) return 0;
        return Math.floor((Date.now() - this.startTime) / 1000);
    }

    _getSupportedMimeType() {
        const types = [
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm;codecs=h264,opus',
            'video/webm',
        ];
        return types.find(t => MediaRecorder.isTypeSupported(t)) || 'video/webm';
    }

    _startTimer() {
        this._stopTimer();
        this.timerInterval = setInterval(() => {
            if (typeof this.onTimerTick === 'function') {
                this.onTimerTick(this.getDuration());
            }
        }, 1000);
    }

    _stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    _stopStream() {
        if (this.stream) {
            this.stream.getTracks().forEach(t => t.stop());
            this.stream = null;
        }
    }

    _onStop() {
        if (typeof this.onComplete === 'function') {
            this.onComplete(this.getBlob());
        }
    }

    _notify() {
        if (typeof this.onStateChange === 'function') {
            this.onStateChange(this.state);
        }
    }
}

// Export for use in popup.js
if (typeof window !== 'undefined') {
    window.SnapUIRecorder = SnapUIRecorder;
}
