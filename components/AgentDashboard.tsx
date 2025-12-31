'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import SectionCard from './SectionCard';
import useLocalStorage from '@/hooks/useLocalStorage';
import {
  MetadataBlueprint,
  ScriptSegment,
  createMetadataBlueprint,
  createPostingRoutine,
  createScriptBlueprint,
  createShotlist,
  createVoiceGuide
} from '@/lib/agent';
import { uploadVideoWithProgress } from '@/lib/youtube';

type MetadataFormState = {
  topic: string;
  niche: string;
  audience: string;
  keywords: string;
  tone: 'cinematic' | 'energetic' | 'documentary';
};

type ScriptFormState = {
  duration: '60' | '180' | '300';
  keyMomentsText: string;
  cta: string;
};

type UploadMetaState = {
  title: string;
  description: string;
  tags: string;
  privacyStatus: 'public' | 'private' | 'unlisted';
  categoryId: string;
  language: string;
};

type UploadState =
  | { status: 'idle'; progress: number }
  | { status: 'preparing'; progress: number }
  | { status: 'uploading'; progress: number }
  | { status: 'success'; progress: number; videoId?: string; response?: unknown }
  | { status: 'error'; progress: number; message: string };

const CATEGORY_OPTIONS = [
  { id: '27', label: 'Education' },
  { id: '26', label: 'Howto & Style' },
  { id: '28', label: 'Science & Technology' },
  { id: '1', label: 'Film & Animation' },
  { id: '2', label: 'Autos & Vehicles' }
];

const TONE_OPTIONS: MetadataFormState['tone'][] = ['cinematic', 'energetic', 'documentary'];
const PRIVACY_OPTIONS: UploadMetaState['privacyStatus'][] = ['public', 'unlisted', 'private'];

const DEFAULT_METADATA: MetadataFormState = {
  topic: 'AI Automation Blueprint',
  niche: 'Faceless YouTube',
  audience: 'digital creators',
  keywords: 'faceless youtube,automation ai,youtube upload agent,voiceover tips',
  tone: 'cinematic'
};

const DEFAULT_SCRIPT: ScriptFormState = {
  duration: '180',
  keyMomentsText: ['Hook का कारण', 'मुख्य समस्या', 'Framework या Solution', 'Real-Life Example', 'Outro CTA']
    .join('\n'),
  cta: 'Subscribe कीजिए ताकि आप अगली Automation Strategy मिस न करें।'
};

const DEFAULT_UPLOAD_META: UploadMetaState = {
  title: '',
  description: '',
  tags: '',
  privacyStatus: 'unlisted',
  categoryId: '27',
  language: 'hi'
};

export default function AgentDashboard() {
  const [metadataForm, setMetadataForm] = useLocalStorage<MetadataFormState>(
    'agentic.metadata.form',
    DEFAULT_METADATA
  );

  const [scriptForm, setScriptForm] = useLocalStorage<ScriptFormState>('agentic.script.form', DEFAULT_SCRIPT);
  const [blueprint, setBlueprint] = useState<MetadataBlueprint | null>(null);
  const [scriptPlan, setScriptPlan] = useState(() =>
    createScriptBlueprint({
      topic: DEFAULT_METADATA.topic,
      tone: DEFAULT_METADATA.tone,
      duration: DEFAULT_SCRIPT.duration,
      keyMoments: DEFAULT_SCRIPT.keyMomentsText.split('\n').map((item) => item.trim()).filter(Boolean),
      cta: DEFAULT_SCRIPT.cta
    })
  );

  const [shotlist, setShotlist] = useState(() =>
    createShotlist(DEFAULT_METADATA.topic, scriptPlan.segments as ScriptSegment[])
  );

  const [voiceGuide, setVoiceGuide] = useState(() => createVoiceGuide(DEFAULT_METADATA.tone));
  const [postingRoutine, setPostingRoutine] = useState(() => createPostingRoutine(DEFAULT_METADATA.niche));

  const [uploadMeta, setUploadMeta] = useLocalStorage<UploadMetaState>('agentic.upload.meta', DEFAULT_UPLOAD_META);
  const [autoSyncMeta, setAutoSyncMeta] = useLocalStorage<boolean>('agentic.upload.autosync', true);
  const [uploadState, setUploadState] = useState<UploadState>({ status: 'idle', progress: 0 });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const generatedBlueprint = useMemo(() => {
    try {
      return createMetadataBlueprint({
        topic: metadataForm.topic,
        niche: metadataForm.niche,
        audience: metadataForm.audience,
        keywordFocus: metadataForm.keywords
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        tone: metadataForm.tone
      });
    } catch (error) {
      console.error(error);
      return null;
    }
  }, [metadataForm]);

  useEffect(() => {
    if (!generatedBlueprint) return;
    setBlueprint(generatedBlueprint);
  }, [generatedBlueprint]);

  useEffect(() => {
    if (!autoSyncMeta || !blueprint) return;
    setUploadMeta((current) => {
      if (
        current.title === blueprint.title &&
        current.description === blueprint.description &&
        current.tags === blueprint.tags.join(', ')
      ) {
        return current;
      }
      return {
        ...current,
        title: blueprint.title,
        description: blueprint.description,
        tags: blueprint.tags.join(', ')
      };
    });
  }, [autoSyncMeta, blueprint, setUploadMeta]);

  const handleMetadataSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!generatedBlueprint) return;
    setPostingRoutine(createPostingRoutine(metadataForm.niche));
  };

  const handleScriptGenerate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const keyMoments = scriptForm.keyMomentsText
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean);
      const plan = createScriptBlueprint({
        topic: metadataForm.topic,
        tone: metadataForm.tone,
        duration: scriptForm.duration,
        keyMoments,
        cta: scriptForm.cta
      });
      setScriptPlan(plan);
      setShotlist(createShotlist(metadataForm.topic, plan.segments as ScriptSegment[]));
      setVoiceGuide(createVoiceGuide(metadataForm.tone));
    } catch (error) {
      console.error('Script generator error', error);
    }
  };

  const resetUploadState = () => setUploadState({ status: 'idle', progress: 0 });

  const handleUploadSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile) {
      setUploadState({ status: 'error', progress: 0, message: 'वीडियो फ़ाइल चुनें।' });
      return;
    }

    try {
      setUploadState({ status: 'preparing', progress: 0 });
      const response = await fetch('/api/youtube/create-upload-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: uploadMeta.title,
          description: uploadMeta.description,
          tags: uploadMeta.tags
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
          privacyStatus: uploadMeta.privacyStatus,
          categoryId: uploadMeta.categoryId,
          language: uploadMeta.language,
          fileSize: selectedFile.size,
          mimeType: selectedFile.type
        })
      });

      if (!response.ok) {
        const detail = await response.json();
        throw new Error(detail.error || 'YouTube से अपलोड सत्र प्राप्त नहीं हुआ।');
      }

      const { uploadUrl, accessToken } = (await response.json()) as {
        uploadUrl: string;
        accessToken: string;
      };

      setUploadState({ status: 'uploading', progress: 3 });

      const uploadResponse = await uploadVideoWithProgress({
        uploadUrl,
        accessToken,
        file: selectedFile,
        onProgress: (value) => {
          setUploadState((prev) => ({ ...prev, progress: value, status: 'uploading' }));
        }
      });

      const payload = uploadResponse.status === 200 ? await uploadResponse.json() : undefined;
      const videoId = payload?.id;

      setUploadState({
        status: 'success',
        progress: 100,
        videoId,
        response: payload
      });
    } catch (error) {
      setUploadState({
        status: 'error',
        progress: 0,
        message: error instanceof Error ? error.message : 'अज्ञात त्रुटि'
      });
    }
  };

  return (
    <main style={{ padding: '3rem max(4vw, 2.5rem)', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <header className="surface" style={{ padding: '2.5rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
        <span className="pill">Automation Studio • Faceless Agent</span>
        <h1 className="headline">आपके YouTube faceless चैनल के लिए ऑटोमेशन एजेंट</h1>
        <p className="subline">
          रणनीति से लेकर स्क्रिप्ट, बी-रोल, वॉइस और अपलोड तक — सब एक ही जगह। अपना niche चुनें, blueprint तैयार करें और
          YouTube Data API के ज़रिए सीधे अपलोड करें।
        </p>
      </header>

      <div className="grid-auto" style={{ gap: '2rem' }}>
        <SectionCard
          title="Channel Strategy Blueprint"
          description="AI assisted planning जिससे आप faceless ब्रांड को लगातार बढ़ा सकें।"
          badge="STEP 1"
          actions={
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              <input
                type="checkbox"
                checked={autoSyncMeta}
                onChange={(event) => setAutoSyncMeta(event.target.checked)}
              />
              Upload metadata auto-sync
            </label>
          }
        >
          <form onSubmit={handleMetadataSubmit} className="grid-2">
            <div className="input">
              <label>वीडियो टॉपिक</label>
              <input
                value={metadataForm.topic}
                onChange={(event) => setMetadataForm({ ...metadataForm, topic: event.target.value })}
                placeholder="उदाहरण: Automate faceless channel research"
              />
            </div>
            <div className="input">
              <label>Niche / Category</label>
              <input
                value={metadataForm.niche}
                onChange={(event) => setMetadataForm({ ...metadataForm, niche: event.target.value })}
                placeholder="उदाहरण: AI Automation"
              />
            </div>
            <div className="input">
              <label>Audience Persona</label>
              <input
                value={metadataForm.audience}
                onChange={(event) => setMetadataForm({ ...metadataForm, audience: event.target.value })}
                placeholder="उदाहरण: busy creators"
              />
            </div>
            <div className="input">
              <label>Keyword Cluster (comma separated)</label>
              <input
                value={metadataForm.keywords}
                onChange={(event) => setMetadataForm({ ...metadataForm, keywords: event.target.value })}
                placeholder="faceless monetization, youtube automation, ai voice"
              />
            </div>
            <div className="input">
              <label>Visual & Voice Tone</label>
              <select
                value={metadataForm.tone}
                onChange={(event) =>
                  setMetadataForm({ ...metadataForm, tone: event.target.value as MetadataFormState['tone'] })
                }
              >
                {TONE_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
              <button className="button" type="submit">
                Blueprint रीफ्रेश करें
              </button>
            </div>
          </form>

          {blueprint && (
            <div className="surface" style={{ marginTop: '1.5rem', background: 'rgba(255,255,255,0.02)' }}>
              <div className="stack" style={{ gap: '0.75rem' }}>
                <div className="stack">
                  <span className="chip">Recommended Title</span>
                  <p style={{ fontSize: '1.1rem', fontWeight: 600 }}>{blueprint.title}</p>
                </div>
                <div className="stack">
                  <span className="chip">Description Draft</span>
                  <pre
                    style={{
                      whiteSpace: 'pre-wrap',
                      background: 'rgba(0,0,0,0.25)',
                      padding: '1rem',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid rgba(255,255,255,0.06)',
                      fontSize: '0.95rem'
                    }}
                  >
                    {blueprint.description}
                  </pre>
                </div>
                <div className="stack" style={{ gap: '0.5rem' }}>
                  <span className="chip">Suggested Tags</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {blueprint.tags.map((tag) => (
                      <span key={tag} className="pill">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="stack" style={{ gap: '0.4rem' }}>
                  <span className="chip">Publishing Cadence</span>
                  <p>{postingRoutine.cadence}</p>
                  <ul style={{ display: 'grid', gap: '0.35rem', listStyle: 'none' }}>
                    {postingRoutine.daySplit.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Script Designer & Voice Flow"
          description="Hook, सेक्शन और CTA को ऑटो-स्टोरी मोड में क्यूरेट करें।"
          badge="STEP 2"
        >
          <form onSubmit={handleScriptGenerate} className="grid-2">
            <div className="input">
              <label>वीडियो की कुल लंबाई</label>
              <select
                value={scriptForm.duration}
                onChange={(event) =>
                  setScriptForm({ ...scriptForm, duration: event.target.value as ScriptFormState['duration'] })
                }
              >
                <option value="60">60 सेकेंड शॉर्ट</option>
                <option value="180">3 मिनट डीप डाइव</option>
                <option value="300">5 मिनट मिनी-डॉक</option>
              </select>
            </div>
            <div className="input">
              <label>Call To Action</label>
              <input
                value={scriptForm.cta}
                onChange={(event) => setScriptForm({ ...scriptForm, cta: event.target.value })}
                placeholder="Subscribe करें, अगली automation strategy के लिए"
              />
            </div>
            <div className="input" style={{ gridColumn: '1 / -1' }}>
              <label>Key Moments (हर लाइन में एक)</label>
              <textarea
                value={scriptForm.keyMomentsText}
                onChange={(event) => setScriptForm({ ...scriptForm, keyMomentsText: event.target.value })}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
              <button className="button" type="submit">
                Script तैयार करें
              </button>
            </div>
          </form>

          <div className="grid-auto" style={{ marginTop: '1.5rem', gap: '1.25rem' }}>
            <div className="surface" style={{ background: 'rgba(79, 70, 229, 0.08)' }}>
              <span className="chip">Hook Script</span>
              <p style={{ marginTop: '0.75rem', fontSize: '1rem' }}>{scriptPlan.hook}</p>
            </div>
            <div className="grid-auto" style={{ gap: '1rem' }}>
              {scriptPlan.segments.map((segment) => (
                <div key={segment.id} className="surface" style={{ background: 'rgba(255,255,255,0.02)' }}>
                  <h3 style={{ fontSize: '1.05rem', marginBottom: '0.5rem' }}>{segment.title}</h3>
                  <p style={{ color: 'var(--text-muted)', marginBottom: '0.75rem' }}>{segment.narrative}</p>
                  <div className="stack" style={{ gap: '0.35rem' }}>
                    <span className="chip">Visual Direction</span>
                    <p>{segment.visualDirection}</p>
                    <span className="chip">Audio Prompt</span>
                    <p>{segment.audioPrompt}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="surface" style={{ background: 'rgba(255,255,255,0.02)' }}>
              <span className="chip">CTA Delivery</span>
              <p style={{ marginTop: '0.75rem' }}>{scriptPlan.callToAction}</p>
              <div className="stack" style={{ marginTop: '0.75rem' }}>
                <span className="chip">Voice Tone Tips</span>
                <p>{voiceGuide.voiceProfile}</p>
                <p>{voiceGuide.pacingTips}</p>
                <span className="chip">Post Processing Chain</span>
                <p>{voiceGuide.postProcessingChain}</p>
                <span className="chip">AI Voice Ideas</span>
                <ul style={{ listStyle: 'none', display: 'grid', gap: '0.35rem' }}>
                  {voiceGuide.aiVoiceIdeas.map((idea) => (
                    <li key={idea}>• {idea}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="B-Roll & Motion Stack"
          description="हर सेक्शन के लिए विज़ुअल direction और AI assets के prompts."
          badge="STEP 3"
        >
          <div className="grid-2">
            {shotlist.map((shot) => (
              <div key={shot.segmentId} className="surface" style={{ background: 'rgba(255,255,255,0.02)' }}>
                <div className="stack" style={{ gap: '0.5rem' }}>
                  <span className="chip">{shot.overlayText}</span>
                  <div>
                    <strong>Motion Template:</strong>
                    <p>{shot.motionTemplate}</p>
                  </div>
                  <div>
                    <strong>Recommended B-roll:</strong>
                    <ul style={{ listStyle: 'none', display: 'grid', gap: '0.35rem', color: 'var(--text-muted)' }}>
                      {shot.bRollIdeas.map((idea) => (
                        <li key={idea}>• {idea}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <strong>AI Prompts:</strong>
                    <ul style={{ listStyle: 'none', display: 'grid', gap: '0.35rem' }}>
                      {shot.aiAssetPrompts.map((prompt) => (
                        <li key={prompt}>• {prompt}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <strong>Stock Keyword:</strong> <span className="pill">{shot.stockKeyword}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Upload & Publishing Agent"
          description="YouTube Data API से सीधा अपलोड करें। पहले .env में Google OAuth credentials सेट करें।"
          badge="STEP 4"
          actions={
            <button
              className="button secondary"
              type="button"
              onClick={() => {
                if (!blueprint) return;
                setAutoSyncMeta(false);
                setUploadMeta({
                  ...uploadMeta,
                  title: blueprint.title,
                  description: blueprint.description,
                  tags: blueprint.tags.join(', ')
                });
              }}
            >
              Blueprint से Metadata लाएं
            </button>
          }
        >
          <form onSubmit={handleUploadSubmit} className="grid-auto" style={{ gap: '1.2rem' }}>
            <div className="grid-2">
              <div className="input">
                <label>वीडियो शीर्षक</label>
                <input
                  value={uploadMeta.title}
                  onChange={(event) => {
                    setAutoSyncMeta(false);
                    setUploadMeta({ ...uploadMeta, title: event.target.value });
                  }}
                  required
                />
              </div>
              <div className="input">
                <label>Privacy</label>
                <select
                  value={uploadMeta.privacyStatus}
                  onChange={(event) =>
                    setUploadMeta({
                      ...uploadMeta,
                      privacyStatus: event.target.value as UploadMetaState['privacyStatus']
                    })
                  }
                >
                  {PRIVACY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="input">
              <label>विवरण</label>
              <textarea
                value={uploadMeta.description}
                onChange={(event) => {
                  setAutoSyncMeta(false);
                  setUploadMeta({ ...uploadMeta, description: event.target.value });
                }}
                required
              />
            </div>

            <div className="grid-2">
              <div className="input">
                <label>टैग्स (comma separated)</label>
                <input
                  value={uploadMeta.tags}
                  onChange={(event) => {
                    setAutoSyncMeta(false);
                    setUploadMeta({ ...uploadMeta, tags: event.target.value });
                  }}
                />
              </div>
              <div className="input">
                <label>Category</label>
                <select
                  value={uploadMeta.categoryId}
                  onChange={(event) => setUploadMeta({ ...uploadMeta, categoryId: event.target.value })}
                >
                  {CATEGORY_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="input">
                <label>Language code</label>
                <input
                  value={uploadMeta.language}
                  onChange={(event) => setUploadMeta({ ...uploadMeta, language: event.target.value })}
                  placeholder="hi"
                />
              </div>
              <div className="input">
                <label>वीडियो फ़ाइल</label>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    setSelectedFile(file ?? null);
                    resetUploadState();
                  }}
                  required
                />
                {selectedFile && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    {selectedFile.name} • {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button className="button" type="submit" disabled={uploadState.status === 'uploading'}>
                {uploadState.status === 'uploading' ? 'Uploading...' : 'YouTube पर भेजें'}
              </button>
              <button
                className="button secondary"
                type="button"
                onClick={() => {
                  setUploadMeta(DEFAULT_UPLOAD_META);
                  setSelectedFile(null);
                  resetUploadState();
                }}
              >
                फ़ॉर्म रीसेट
              </button>
            </div>
          </form>

          <div className="surface" style={{ marginTop: '1.5rem', background: 'rgba(255,255,255,0.02)' }}>
            <h3 style={{ fontSize: '1.05rem', marginBottom: '0.5rem' }}>Upload Status</h3>
            {uploadState.status === 'idle' && <p>YouTube अपलोड शुरू करने के लिए फ़ॉर्म पूरा करें।</p>}
            {uploadState.status === 'preparing' && <p>Google Access Token प्राप्त किया जा रहा है…</p>}
            {uploadState.status === 'uploading' && (
              <div className="stack">
                <p>अपलोड जारी है…</p>
                <div
                  style={{
                    height: '8px',
                    borderRadius: '999px',
                    background: 'rgba(255,255,255,0.08)'
                  }}
                >
                  <div
                    style={{
                      width: `${uploadState.progress}%`,
                      background: 'var(--primary)',
                      height: '100%',
                      borderRadius: '999px',
                      transition: 'width 120ms linear'
                    }}
                  />
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  {uploadState.progress}% पूरा हुआ। ब्राउज़र टैब खुला रखें।
                </p>
              </div>
            )}
            {uploadState.status === 'success' && (
              <div className="stack">
                <p>अपलोड सफल! {uploadState.videoId ? `Video ID: ${uploadState.videoId}` : null}</p>
                <pre
                  style={{
                    whiteSpace: 'pre-wrap',
                    background: 'rgba(79, 70, 229, 0.08)',
                    padding: '1rem',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.85rem'
                  }}
                >
                  {JSON.stringify(uploadState.response, null, 2)}
                </pre>
              </div>
            )}
            {uploadState.status === 'error' && (
              <p style={{ color: '#f87171' }}>त्रुटि: {uploadState.message}</p>
            )}
          </div>
        </SectionCard>
      </div>
    </main>
  );
}
