# Build PATCH_reasoning.json from out/ (fixer) + verify/ (independent check) + overrides.json.
# Rules: FIX -> newSolution, replaced by the verifier's fixedSolution when the verifier raised a
# high/medium issue with one (or low with one, if listed in overrides "acceptLow"). NEEDS_FOUNDER and
# NO_CHANGE are not patched unless overrides says so.
import json,glob,os,sys,re
W=os.path.dirname(os.path.abspath(__file__)); OUT=sys.argv[1]
ov=json.load(open(W+'/overrides.json')) if os.path.exists(W+'/overrides.json') else {}
patch=[]; founder=[]; nochange=[]; unresolved=[]
for f in sorted(glob.glob(W+'/in/batch-*.json')):
    n=re.search(r'batch-(\d+)',f).group(1)
    ins={i['questionId']:i for i in json.load(open(f))}
    outs=json.load(open(f'{W}/out/batch-{n}.json'))
    vp=f'{W}/verify/batch-{n}.json'
    if not os.path.exists(vp): sys.exit(f'batch {n}: no verify file yet')
    issues={}
    for i in json.load(open(vp))['issues']: issues.setdefault(i['questionId'],[]).append(i)
    for o in outs:
        q=o['questionId']; i=ins[q]; iss=issues.get(q,[])
        dec=ov.get('decision',{}).get(q,o['decision'])
        sol=ov.get('solution',{}).get(q)
        if sol is None and dec=='FIX':
            sol=o['newSolution']
            fixes=[x for x in iss if x.get('fixedSolution') and (x['severity'] in('high','medium') or q in ov.get('acceptLow',[]))]
            if len(fixes)>1: unresolved.append((o['label'],'multiple verifier fixes'))
            if fixes: sol=fixes[-1]['fixedSolution']
            for x in iss:
                if x['severity'] in('high','medium') and not x.get('fixedSolution') and q not in ov.get('resolved',[]):
                    unresolved.append((o['label'],x['severity'],x['problem'][:200]))
        if dec=='FIX':
            patch.append({'questionId':q,'label':o['label'],'oldSolution':i['currentSolution'],'newSolution':sol,
                          'finalAnswerChanged':q in ov.get('finalAnswerChanged',[]),'reason':o['reason']})
        elif dec=='NEEDS_FOUNDER': founder.append({'label':o['label'],'reason':o['reason'],'proposedSolution':o.get('newSolution')})
        else:
            nochange.append({'label':o['label'],'reason':o['reason']})
            for x in iss:
                if x['severity'] in('high','medium') and q not in ov.get('resolved',[]): unresolved.append((o['label'],'NO_CHANGE but verifier:',x['problem'][:200]))
json.dump(patch,open(OUT+'/PATCH_reasoning.json','w'),indent=1,ensure_ascii=False)
json.dump({'needsFounder':founder,'noChange':nochange},open(OUT+'/NOT_PATCHED.json','w'),indent=1,ensure_ascii=False)
print('patch',len(patch),'founder',len(founder),'nochange',len(nochange))
print('UNRESOLVED',len(unresolved)); [print('  ',u) for u in unresolved]
