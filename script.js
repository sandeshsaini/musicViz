document.addEventListener('DOMContentLoaded', () => {
    const playBtn = document.querySelector('.play-btn');
    const playIcon = playBtn.querySelector('i');
    const glassPlayer = document.querySelector('.glass-player');
    const canvas = document.getElementById('visualizer');
    const ctx = canvas.getContext('2d');
    const audioUpload = document.getElementById('audio-upload');
    const playlistContainer = document.querySelector('.playlist');
    const trackTitle = document.querySelector('.track-title');
    const trackArtist = document.querySelector('.track-artist');
    const micBtn = document.querySelector('.fa-microphone').parentElement;
    
    // Progress Bar Elements
    const progressBar = document.querySelector('.progress-bar');
    const progressFill = document.querySelector('.progress-fill');
    const currentTimeEl = document.querySelector('.current-time');
    const totalTimeEl = document.querySelector('.total-time');
    
    // Audio elements
    let audio = new Audio();
    audio.crossOrigin = "anonymous";
    let isPlaying = false;
    let audioContext;
    let analyser;
    let dataArray;
    let source;
    let animationId;
    let micStream = null;
    let micSource = null;
    let isMicActive = false;
    
    let songs = [
        { title: "No Track Loaded", artist: "Please select a song", src: null, duration: "--:--" },
        { title: "Demo Mode", artist: "Upload tracks to proceed", src: null, duration: "--:--" }
    ];
    let currentSongIndex = 0;
    
    // Set canvas dimensions
    const resizeCanvas = () => {
        canvas.width = canvas.parentElement.clientWidth;
        canvas.height = canvas.parentElement.clientHeight;
    };
    
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    const initAudio = () => {
        if (audioContext) return;
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        source = audioContext.createMediaElementSource(audio);
        source.connect(analyser); // Connect music to analyser
        source.connect(audioContext.destination); // Connect music directly to speakers
        dataArray = new Uint8Array(analyser.frequencyBinCount);
    };

    const loadSong = (index) => {
        if(songs.length === 0) return;
        const song = songs[index];
        trackTitle.innerText = song.title;
        trackArtist.innerText = song.artist;
        if (song.src) {
            audio.src = song.src;
            audio.load();
        } else {
            audio.src = ""; // empty
        }
        
        // Reset progress UI
        progressFill.style.width = '0%';
        currentTimeEl.innerText = '0:00';
        totalTimeEl.innerText = song.duration !== "--:--" ? song.duration : '0:00';
        
        updatePlaylistUI();
    };

    const renderPlaylist = () => {
        playlistContainer.innerHTML = '';
        songs.forEach((song, index) => {
            const li = document.createElement('li');
            li.className = `playlist-item ${index === currentSongIndex ? 'active' : ''}`;
            li.innerHTML = `
                <div class="item-info">
                    <h4>${song.title}</h4>
                    <p>${song.artist}</p>
                </div>
                <span class="duration">${song.duration}</span>
            `;
            li.addEventListener('click', () => {
                if(isMicActive) toggleMic(); // Turn off mic if we pick a song
                currentSongIndex = index;
                loadSong(currentSongIndex);
                if (song.src) {
                    playAudio();
                } else {
                    if (!isPlaying) togglePlay(); 
                }
            });
            playlistContainer.appendChild(li);
        });
    };

    const updatePlaylistUI = () => {
        const items = document.querySelectorAll('.playlist-item');
        items.forEach((item, idx) => {
            if(idx === currentSongIndex) item.classList.add('active');
            else item.classList.remove('active');
        });
    };

    const formatTime = (seconds) => {
        if(isNaN(seconds)) return "--:--";
        const min = Math.floor(seconds / 60);
        const sec = Math.floor(seconds % 60);
        return `${min}:${sec < 10 ? '0' : ''}${sec}`;
    };

    // Upload functionality
    audioUpload.addEventListener('change', (e) => {
        const files = Array.from(e.target.files);
        if(files.length > 0) {
            let wasEmpty = false;
            // Remove dummy placeholders from list
            if(songs.length > 0 && songs[0].src === null) {
                songs = [];
                wasEmpty = true;
            }
            files.forEach(file => {
                const url = URL.createObjectURL(file);
                const title = file.name.replace(/\.[^/.]+$/, ""); 
                songs.push({
                    title: title,
                    artist: "Local Device",
                    src: url,
                    duration: "--:--"
                });
            });
            renderPlaylist();
            
            // Auto load and play the first one we just newly added if list was empty
            if(wasEmpty) {
                currentSongIndex = 0;
                loadSong(currentSongIndex);
                if(!isMicActive) {
                     playAudio();
                }
            }
        }
    });

    // Mic functionality
    const toggleMic = async () => {
        if (isMicActive) {
            // Stop Mic
            if (micStream) {
                micStream.getTracks().forEach(track => track.stop());
            }
            if (micSource) {
                micSource.disconnect();
            }
            if(source) {
                // Reconnect music source to analyser
                source.connect(analyser);
            }
            isMicActive = false;
            micBtn.style.color = 'rgba(255,255,255,0.7)';
            micBtn.style.background = 'transparent';
            micBtn.style.boxShadow = 'none';
            
            // if we were dummy playing using mic, turn off playing look
            if(isPlaying && !audio.src) {
                isPlaying = false;
                glassPlayer.classList.remove('playing');
                playIcon.classList.remove('fa-pause');
                playIcon.classList.add('fa-play');
            }
        } else {
            // Start Mic
            try {
                initAudio();
                if(audioContext.state === 'suspended') {
                    audioContext.resume();
                }
                micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
                micSource = audioContext.createMediaStreamSource(micStream);
                
                if(source) {
                    // Disconnect current music source so it doesnt mix with microphone
                    source.disconnect(analyser); 
                }
                
                // Connect mic to analyser (not to destination to prevent feedback echos!)
                micSource.connect(analyser);
                
                // Pause existing music output if playing
                if(isPlaying && audio.src) {
                    audio.pause();
                    playIcon.classList.remove('fa-pause');
                    playIcon.classList.add('fa-play');
                }
                
                isMicActive = true;
                isPlaying = true; // Tell the visualizer loop to actively pull data
                glassPlayer.classList.add('playing'); // spins vinyl
                
                micBtn.style.color = '#fff';
                micBtn.style.background = 'rgba(255, 68, 68, 0.4)';
                micBtn.style.boxShadow = '0 0 15px rgba(255, 68, 68, 0.5)';
            } catch (err) {
                console.error("Mic access denied.", err);
                alert("Microphone access denied. Please allow microphone permissions in your browser.");
            }
        }
    };

    micBtn.addEventListener('click', toggleMic);
    
    // Make circular array symmetrical
    const drawVisualizer = () => {
        animationId = requestAnimationFrame(drawVisualizer);
        
        // Use real audio/mic data if available and playing
        if(analyser && isPlaying && (audio.src || isMicActive)) {
            analyser.getByteFrequencyData(dataArray);
        } else {
            // Simulated fake dummy data when paused or empty
            if (!dataArray || (!audio.src && !isMicActive)) dataArray = new Uint8Array(128);
            for (let i = 0; i < dataArray.length; i++) {
                const noise = Math.random() * 50 + 50;
                const beat = isPlaying ? Math.sin(Date.now() / 200 + i / 5) * 50 + 50 : 0;
                const volume = isPlaying ? 1 : 0.2;
                dataArray[i] = (noise + beat) * volume;
            }
        }
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const radius = Math.min(centerX, centerY) - 140;
        
        // Frequencies above array middle are mostly zero/empty for music
        // So we just iterate over 64 of the 128 items and mirror them for a full circle without flat empty halves
        const activeBars = 64; 
        const angleStep = Math.PI / activeBars; 
        
        // Draw the right and left sides simultaneously to form a symmetrical circle
        for (let i = 0; i < activeBars; i++) {
            const value = dataArray[i];
            const barHeight = isPlaying ? (value / 255) * 120 : (value / 255) * 20;
            const hue = (i / activeBars) * 360;
            const lightness = isPlaying ? 50 + (value / 255) * 20 : 50;
            
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.strokeStyle = `hsl(${hue}, 80%, ${lightness}%)`;
            ctx.shadowBlur = 15;
            ctx.shadowColor = `hsl(${hue}, 80%, ${lightness}%)`;
            
            // Draw Right Side (0 to PI)
            const angle1 = i * angleStep;
            const x1_1 = centerX + Math.cos(angle1) * radius;
            const y1_1 = centerY + Math.sin(angle1) * radius;
            const x2_1 = centerX + Math.cos(angle1) * (radius + barHeight);
            const y2_1 = centerY + Math.sin(angle1) * (radius + barHeight);
            
            ctx.beginPath();
            ctx.moveTo(x1_1, y1_1);
            ctx.lineTo(x2_1, y2_1);
            ctx.stroke();
            
            // Draw Left Side (PI to 2PI)
            const angle2 = Math.PI * 2 - i * angleStep;
            const x1_2 = centerX + Math.cos(angle2) * radius;
            const y1_2 = centerY + Math.sin(angle2) * radius;
            const x2_2 = centerX + Math.cos(angle2) * (radius + barHeight);
            const y2_2 = centerY + Math.sin(angle2) * (radius + barHeight);
            
            ctx.beginPath();
            ctx.moveTo(x1_2, y1_2);
            ctx.lineTo(x2_2, y2_2);
            ctx.stroke();
        }
        
        // Pulse background blobs
        if (isPlaying) {
            let sum = 0;
            // Get average of lower frequencies primarily
            for (let i = 0; i < 15; i++) sum += dataArray[i];
            const average = sum / 15; 
            
            const blobs = document.querySelectorAll('.color-blob');
            blobs.forEach((blob, index) => {
                const scale = 1 + (average / 255) * 0.3 * (index % 2 === 0 ? 1 : -1);
                blob.style.transform = `scale(${scale})`; 
            });
        }
    };
    
    // Playback Controls
    const playAudio = () => {
        if(isMicActive) toggleMic(); // disable mic if starting music
        if(audio.src) {
            initAudio();
            if(audioContext.state === 'suspended') {
                audioContext.resume();
            }
            audio.play();
        }
        isPlaying = true;
        playIcon.classList.remove('fa-play');
        playIcon.classList.add('fa-pause');
        glassPlayer.classList.add('playing');
    };
    
    const pauseAudio = () => {
        if(audio.src) {
            audio.pause();
        }
        isPlaying = false;
        playIcon.classList.remove('fa-pause');
        playIcon.classList.add('fa-play');
        glassPlayer.classList.remove('playing');
    };

    const togglePlay = () => {
        if(isMicActive) toggleMic(); // turn off mic logic
        if (isPlaying) pauseAudio();
        else playAudio();
    };

    playBtn.addEventListener('click', togglePlay);
    
    document.querySelector('.fa-step-forward').parentElement.addEventListener('click', () => {
        if(songs.length === 0) return;
        currentSongIndex = (currentSongIndex + 1) % songs.length;
        loadSong(currentSongIndex);
        if(isPlaying) playAudio();
    });
    
    document.querySelector('.fa-step-backward').parentElement.addEventListener('click', () => {
        if(songs.length === 0) return;
        currentSongIndex = (currentSongIndex - 1 + songs.length) % songs.length;
        loadSong(currentSongIndex);
        if(isPlaying) playAudio();
    });
    
    // Progress Bar Interactions
    audio.addEventListener('timeupdate', () => {
        if(!audio.duration || isNaN(audio.duration)) return;
        const progressPercent = (audio.currentTime / audio.duration) * 100;
        progressFill.style.width = `${progressPercent}%`;
        currentTimeEl.innerText = formatTime(audio.currentTime);
    });

    progressBar.addEventListener('click', (e) => {
        if(audio.src && !isNaN(audio.duration)) {
            const width = progressBar.clientWidth;
            const clickX = e.offsetX;
            audio.currentTime = (clickX / width) * audio.duration;
        }
    });

    audio.addEventListener('ended', () => {
        document.querySelector('.fa-step-forward').parentElement.click();
    });
    
    audio.addEventListener('loadedmetadata', () => {
        if(songs[currentSongIndex]) {
            const formatted = formatTime(audio.duration);
            songs[currentSongIndex].duration = formatted;
            totalTimeEl.innerText = formatted;
            renderPlaylist();
        }
    });

    // Init defaults
    renderPlaylist();
    loadSong(currentSongIndex);
    drawVisualizer();
});
