import directorImg from '../assets/images/pixar_office_director_1798215286374.jpg';
import researcherImg from '../assets/images/pixar_researcher_agent_1798215285445.jpg';
import architectImg from '../assets/images/pixar_architect_agent_1798215286950.jpg';
import developerImg from '../assets/images/pixar_developer_agent_1798215287504.jpg';
import assessorImg from '../assets/images/pixar_assessor_agent_1798215287649.jpg';
import releaseOfficerImg from '../assets/images/pixar_release_officer_1798215287521.jpg';
import deployerImg from '../assets/images/pixar_deployer_agent_1798295203115.jpg';

export interface SpecialistAvatarMeta {
  img: string;
  alt: string;
  color: string;
  short: string;
  charDur: string;
  charDelay: string;
}

export const SPECIALIST_AVATARS: Record<string, SpecialistAvatarMeta> = {
  'office-director': {
    img: directorImg,
    alt: 'Office Director full-body 3D character holding holographic clipboard',
    color: '#38bdf8',
    short: 'Office Director',
    charDur: '4.4s',
    charDelay: '0s',
  },
  'office-researcher': {
    img: researcherImg,
    alt: 'Researcher full-body 3D character with magnifying lens and pad',
    color: '#22d3ee',
    short: 'Researcher',
    charDur: '4.1s',
    charDelay: '0.5s',
  },
  'office-architect': {
    img: architectImg,
    alt: 'Architect full-body 3D character sketching violet wireframe nodes',
    color: '#a78bfa',
    short: 'Architect',
    charDur: '4.8s',
    charDelay: '1.1s',
  },
  'office-builder': {
    img: developerImg,
    alt: 'Developer full-body 3D character holding glowing emerald laptop',
    color: '#34d399',
    short: 'Developer',
    charDur: '4.2s',
    charDelay: '0.3s',
  },
  'office-assessor': {
    img: assessorImg,
    alt: 'Assessor full-body 3D character holding glowing amber checklist',
    color: '#fbbf24',
    short: 'Assessor',
    charDur: '4.6s',
    charDelay: '1.5s',
  },
  'office-publisher': {
    img: releaseOfficerImg,
    alt: 'Release Officer full-body 3D character with briefcase and keycard',
    color: '#fb7185',
    short: 'Release Officer',
    charDur: '4.5s',
    charDelay: '0.8s',
  },
  'office-deployer': {
    img: deployerImg,
    alt: 'Deployer full-body 3D character holding deployment tablet and glowing rocket module',
    color: '#fb923c',
    short: 'Deployer',
    charDur: '4.3s',
    charDelay: '1.3s',
  },
};
