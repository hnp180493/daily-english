import { checkAnswers } from './checks';
import { PASSAGES } from './index';

checkAnswers(PASSAGES.filter((_, i) => i % 2 === 1));
