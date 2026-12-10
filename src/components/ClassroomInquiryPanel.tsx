import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';

interface InquiryActivity {
  id: string;
  numberLabel: string;
  title: string;
  stageTag: string;
  instruction: string;
  questionStageLabel: string;
  studentQuestion: string;
  followUpAction?: string;
  teacherNote?: string;
}

const INQUIRY_ACTIVITIES: InquiryActivity[] = [
  {
    id: 'activity-1',
    numberLabel: '활동 1',
    title: '경계 예상하기',
    stageTag: '관찰 · 예상 → 비교',
    instruction:
      '기간을 ‘최근 30일’, 최소 규모를 ‘2.5 이상’, 깊이를 ‘전체’로 설정하고 ‘판 경계 표시’는 꺼 두세요.',
    questionStageLabel: '학생용 질문 (관찰 · 예상)',
    studentQuestion:
      '지진이 모여 있는 곳은 어떤 모양인가? 이 분포를 보고 판 경계를 어디에 그릴 수 있을까?',
    followUpAction:
      '예상을 정리한 뒤, 상단의 ‘판 경계 표시’를 켜고 내가 생각한 경계와 비교해 보세요.',
  },
  {
    id: 'activity-2',
    numberLabel: '활동 2',
    title: '예외 찾기',
    stageTag: '관찰 · 비교 → 설명',
    instruction:
      '‘판 경계 표시’를 켠 상태에서 지도를 확대해 경계선 부근과 판 안쪽을 살펴보세요.',
    questionStageLabel: '학생용 질문 (관찰 · 비교)',
    studentQuestion: '모든 지진이 표시된 판 경계선 위에 있는가?',
    teacherNote:
      '판 내부 지진도 있으며 경계 모델의 단순화, 위치 추정과 지도 축척의 영향도 함께 고려해야 합니다.',
  },
  {
    id: 'activity-3',
    numberLabel: '활동 3',
    title: '깊이 비교하기',
    stageTag: '관찰 · 비교 → 설명',
    instruction:
      '‘판 경계 표시’를 켜고 수렴 경계(짙은 붉은 실선) 주변을 보면서 깊이 구간 필터를 바꾸어 비교해 보세요.',
    questionStageLabel: '학생용 질문 (관찰 · 비교)',
    studentQuestion: '얕은 지진과 깊은 지진은 같은 곳에 분포하는가?',
    teacherNote:
      '섭입 지역에서 깊이 분포를 비교할 수 있지만, 최근 자료에 깊은 지진이 충분하지 않을 수 있습니다. 원하는 패턴이 보이지 않는 경우도 관찰 결과로 기록합니다.',
  },
  {
    id: 'activity-4',
    numberLabel: '활동 4',
    title: '규모 조건 바꾸기',
    stageTag: '관찰 · 비교 → 설명',
    instruction:
      '같은 기간을 유지한 채 최소 규모 필터를 ‘2.5 이상’과 ‘4.5 이상’으로 바꾸어 비교해 보세요.',
    questionStageLabel: '학생용 질문 (관찰 · 비교)',
    studentQuestion: '조건을 바꾸니 무엇이 보이고 무엇이 사라지는가?',
    teacherNote: '필터 조건은 우리가 관찰하는 자료의 범위를 바꿉니다.',
  },
  {
    id: 'activity-5',
    numberLabel: '활동 5',
    title: '자료의 한계 찾기',
    stageTag: '예상 · 비교 → 설명',
    instruction:
      '화면의 기간 설정(최근 24시간·7일·30일)과 현재 지도에 나타난 사건 분포 전체를 다시 살펴보세요.',
    questionStageLabel: '학생용 질문 (비교 · 판단)',
    studentQuestion:
      '오늘 화면만으로 어느 지역이 가장 안전한지 또는 다음 지진이 어디서 날지 알 수 있는가?',
    teacherNote:
      '짧은 기간의 사건 분포만으로 안전도나 미래 지진을 판단할 수 없습니다.',
  },
];

export function ClassroomInquiryPanel() {
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});

  const toggleNote = (id: string) => {
    setOpenNotes((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  return (
    <section
      aria-label="수업에서 탐구하기"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-5"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-slate-900">
          <BookOpen className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
          <h2 className="text-base sm:text-lg font-semibold">
            수업에서 탐구하기
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          탐구 순서: 관찰 → 예상 → 비교 → 설명. 각 활동의 안내에 따라 위 필터와
          지도를 직접 조작해 보세요.
        </p>
      </div>

      <ol className="flex flex-col divide-y divide-slate-200 border-t border-slate-200">
        {INQUIRY_ACTIVITIES.map((activity) => {
          const isOpen = Boolean(openNotes[activity.id]);
          const panelId = `${activity.id}-teacher-note`;

          return (
            <li key={activity.id} className="py-5 first:pt-5 last:pb-1 flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                  {activity.numberLabel}. {activity.title}
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  {activity.stageTag}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900">조작 안내: </span>
                <span>{activity.instruction}</span>
              </p>

              <div className="bg-slate-50 rounded-lg p-3.5 flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-sky-800">
                  {activity.questionStageLabel}
                </span>
                <p className="text-sm font-medium text-slate-900 leading-relaxed">
                  {activity.studentQuestion}
                </p>
                {activity.followUpAction && (
                  <p className="text-xs sm:text-sm text-slate-700 pt-1.5 mt-0.5 border-t border-slate-200/80">
                    <span className="font-semibold text-slate-800">비교 활동: </span>
                    {activity.followUpAction}
                  </p>
                )}
              </div>

              {activity.teacherNote && (
                <div className="flex flex-col gap-2 pt-0.5">
                  <div>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleNote(activity.id)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                    >
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isOpen ? '교사용 해설 접기' : '교사용 해설 펼치기'}
                      </span>
                    </button>
                  </div>

                  {isOpen && (
                    <div
                      id={panelId}
                      className="bg-sky-50/60 rounded-lg p-3.5 flex flex-col gap-1"
                    >
                      <span className="text-xs font-semibold text-sky-900">
                        교사용 해설 (설명)
                      </span>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                        {activity.teacherNote}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
